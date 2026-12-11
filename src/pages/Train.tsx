import { playSound } from '../lib/sound';
import { replyFactor } from '../lib/settings';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { Board, parseShapes } from '../components/Board';
import { Button, EmptyState, Icon, LinkButton, Modal, Section, SideBadge } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sanSquares, sideAtPly, sideName, tryMove, type Side } from '../lib/chess';
import { nameLine, positionName } from '../lib/libraryIndex';
import { href, navigate, parseMovesParam, replaceQuery, useRoute } from '../lib/router';
import { useFocusMode } from '../lib/focus';
import { SessionBar } from '../components/SessionBar';
import { clearResume, endActivity, noteActivity, readResume, writeResume } from '../lib/resume';
import {
  INTERVAL_DAYS,
  NEW_PER_KEY,
  NEW_PER_SIZES,
  newPerSession,
  MASTERY_LABEL,
  allLines,
  findNode,
  getState,
  isDue,
  mastery,
  recordResult,
  trainKey,
  useStore,
  type LineProgress,
  type Mastery,
  type Repertoire,
} from '../lib/store';

interface Item {
  repId: string;
  repName: string;
  side: Side;
  line: string[];
}

const DAY = 86400000;

export function relDue(p?: LineProgress): string {
  if (!p || p.due <= Date.now()) return 'Due now';
  const d = p.due - Date.now();
  if (d < 3600000) return `in ${Math.max(1, Math.round(d / 60000))} min`;
  if (d < 20 * 3600000) return `in ${Math.round(d / 3600000)} h`;
  const days = Math.round(d / DAY);
  return days === 1 ? 'tomorrow' : `in ${days} days`;
}

function MasteryBadge({ m }: { m: Mastery }) {
  return <span className={`mastery m-${m}`}>{MASTERY_LABEL[m]}</span>;
}

/** Spaced-repetition stage: 0–5 filled pips. */
function Stage({ p }: { p?: LineProgress }) {
  const box = p?.box ?? 0;
  return (
    <span className="stage" title={`Review stage ${box} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={i <= box ? 'on' : ''} />
      ))}
    </span>
  );
}

type Row = Item & { p?: LineProgress };
type Scope = 'all' | 'w' | 'b' | string; // 'all', a side, 'w/Folder', or a repertoire id
const SIZE_KEY = 'ot.sessionSize';
const SIZES = [5, 10, 20, 0] as const; // 0 = all
const FOCUS_KEY = 'ot.train.focus';
/** Name of the opening a line belongs to, used to learn new lines one opening at a time. */
const groupOf = (it: Item) => nameLine(it.line)?.opening.name ?? it.repName;

function scopeReps(reps: Repertoire[], scope: Scope): Repertoire[] {
  if (scope === 'all') return reps;
  if (scope === 'w' || scope === 'b') return reps.filter((r) => r.side === scope);
  if (/^[wb]\//.test(scope)) return reps.filter((r) => r.side === scope[0] && r.folder === scope.slice(2));
  return reps.filter((r) => r.id === scope);
}
function scopeLabel(reps: Repertoire[], scope: Scope): { path: string; name: string } {
  if (scope === 'all') return { path: 'Everything', name: 'All repertoires' };
  if (scope === 'w' || scope === 'b') return { path: sideName(scope), name: `All ${sideName(scope)} repertoires` };
  if (/^[wb]\//.test(scope)) return { path: sideName(scope[0] as Side), name: scope.slice(2) };
  const r = reps.find((x) => x.id === scope);
  return r ? { path: `${sideName(r.side)}${r.folder ? ` / ${r.folder}` : ''}`, name: r.name } : { path: '', name: 'Repertoire' };
}

const PRIORITY: Record<Mastery, number> = { struggling: 0, learning: 1, known: 2, new: 3 };
/** Lines to fix first, then reviews (oldest first), then new lines. */
function sessionOrder(rows: Row[]): Row[] {
  return rows
    .filter((it) => isDue(it.p))
    .sort((a, b) => PRIORITY[mastery(a.p)] - PRIORITY[mastery(b.p)] || (a.p?.due ?? 0) - (b.p?.due ?? 0));
}

export function TrainPage() {
  const route = useRoute();
  const reps = useStore((s) => s.repertoires);
  const training = useStore((s) => s.training);
  const scope: Scope = route.query.get('rep') ?? 'all';
  const lineParam = parseMovesParam(route.query.get('line'));
  const inSession = route.query.get('s') === '1';
  const saved = useMemo(() => (inSession ? readResume<SavedSession>(RESUME_KEY) : null), [inSession]);
  const pending = useMemo(() => (!inSession ? readResume<SavedSession>(RESUME_KEY) : null), [inSession]);
  const [picker, setPicker] = useState(false);
  const pushed = useRef(false);
  // A session has its own address, so Back returns here instead of leaving, and coming back resumes it.
  const setSession = (list: Item[], replace = false) => {
    writeResume<SavedSession>(RESUME_KEY, { queue: list, idx: 0, results: [], requeued: [] });
    if (replace) replaceQuery({ line: undefined, s: '1' });
    else {
      pushed.current = true;
      navigate(href('/train/lines', { rep: scope === 'all' ? undefined : scope, s: '1' }));
    }
  };
  const endSession = () => {
    clearResume(RESUME_KEY);
    endActivity('train');
    if (pushed.current) {
      pushed.current = false;
      history.back();
    } else replaceQuery({ s: undefined });
  };
  useEffect(() => {
    if (inSession && !saved) replaceQuery({ s: undefined });
  }, [inSession, saved]);
  const [size, setSizeState] = useState<number>(() => {
    const raw = localStorage.getItem(SIZE_KEY);
    const v = raw === null ? NaN : Number(raw);
    return SIZES.includes(v as (typeof SIZES)[number]) ? v : 10;
  });
  const setSize = (n: number) => {
    setSizeState(n);
    localStorage.setItem(SIZE_KEY, String(n));
  };

  const selected = useMemo(() => scopeReps(reps, scope), [reps, scope]);
  const items: Row[] = useMemo(
    () =>
      selected.flatMap((r) =>
        allLines(r.root).map((line) => ({ repId: r.id, repName: r.name, side: r.side, line, p: training[trainKey(r.id, line)] })),
      ),
    [selected, training],
  );

  // Deep link: ?rep=..&line=.. starts a single-line session.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !lineParam.length) return;
    const rep = reps.find((r) => r.id === scope);
    if (!rep) return;
    started.current = true;
    // the requested line may be a prefix of stored lines: train every line that starts with it
    const key = lineParam.join(' ');
    const lines = allLines(rep.root).filter((l) => l.join(' ').startsWith(key));
    if (lines.length) setSession(lines.map((line) => ({ repId: rep.id, repName: rep.name, side: rep.side, line })), true);
    else replaceQuery({ line: undefined });
  }, [lineParam, scope, reps]);

  if (inSession && saved)
    return (
      <div className="page">
        <Session items={saved.queue} saved={saved} onExit={endSession} />
      </div>
    );

  if (!reps.length)
    return (
      <div className="page narrow">
        <h1>Train</h1>
        <EmptyState
          icon="target"
          title="Nothing to train yet"
          action={
            <div className="btn-row center">
              <LinkButton href="#/library" variant="primary" icon="book">
                Find an opening
              </LinkButton>
              <LinkButton href="#/repertoire" icon="tree">
                Build a repertoire
              </LinkButton>
            </div>
          }
        >
          Training quizzes you on the lines in your repertoire. Add a line from a lesson or build one yourself first.
        </EmptyState>
      </div>
    );

  const label = scopeLabel(reps, scope);

  return (
    <div className="page train-page">
      <div className="page-head compact">
        <div>
          <nav className="crumbs" aria-label="Breadcrumb">
            <a href="#/train">Train</a>
            <Icon name="right" size={14} />
            <span>Opening lines</span>
          </nav>
          <h1>Opening lines</h1>
          <p className="lead">
            Play your saved moves from memory; the other side’s moves are played for you. Each session brings back the lines you’ve
            learned just before you forget them, and adds a few new ones from one opening at a time.
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <>
          <ScopeLine label={label} onChange={() => setPicker(true)} />
          <EmptyState icon="tree" title="Nothing here yet" action={<LinkButton href={`#/repertoire/${selected[0]?.id ?? ''}`}>Add moves</LinkButton>}>
            This repertoire has no lines yet. Add some before training.
          </EmptyState>
        </>
      ) : (
        <>
        {pending && pending.idx < pending.queue.length && (
          <div className="card resume-card">
            <Icon name="play" size={18} />
            <span className="grow">
              <strong>You were in the middle of a session</strong>
              <span className="muted small block">
                Line {pending.idx + 1} of {pending.queue.length} – pick up where you stopped.
              </span>
            </span>
            <span className="btn-row">
              <Button variant="primary" size="sm" onClick={() => { pushed.current = true; navigate(href('/train/lines', { rep: scope === 'all' ? undefined : scope, s: '1' })); }}>
                Resume
              </Button>
              <Button size="sm" variant="ghost" onClick={() => { clearResume(RESUME_KEY); endActivity('train'); replaceQuery({}); }}>
                Discard
              </Button>
            </span>
          </div>
        )}
        <TrainOverview items={items} size={size} setSize={setSize} onStart={setSession} scope={<ScopeLine label={label} onChange={() => setPicker(true)} />} />
        </>
      )}

      {picker && (
        <Modal title="What do you want to train?" onClose={() => setPicker(false)}>
          <ScopePicker
            reps={reps}
            scope={scope}
            onPick={(s) => {
              replaceQuery({ rep: s === 'all' ? undefined : s });
              setPicker(false);
            }}
          />
        </Modal>
      )}
    </div>
  );
}

function ScopeLine({ label, onChange }: { label: { path: string; name: string }; onChange: () => void }) {
  return (
    <button className="scope-line" onClick={onChange} aria-label="Choose what to train">
      <Icon name="folder-open" size={16} />
      <span className="muted">Training:</span>
      <strong className="clamp-1">{label.name}</strong>
      <span className="scope-change">Change</span>
    </button>
  );
}

/** Folder-style chooser: everything, a whole side, a sub-folder or one repertoire – each with its due count. */
function ScopePicker({ reps, scope, onPick }: { reps: Repertoire[]; scope: Scope; onPick: (s: Scope) => void }) {
  const training = useStore((s) => s.training);
  const dueOf = (rs: Repertoire[]) => {
    let due = 0;
    let lines = 0;
    for (const r of rs)
      for (const l of allLines(r.root)) {
        lines++;
        if (isDue(training[trainKey(r.id, l)])) due++;
      }
    return { due, lines };
  };
  const row = (s: Scope, icon: string, text: string, rs: Repertoire[], cls = '') => {
    const c = dueOf(rs);
    return (
      <button key={s} className={`rb-file ${cls} ${scope === s ? 'active' : ''}`} onClick={() => onPick(s)}>
        <Icon name={icon} size={16} />
        <span className="rb-name">{text}</span>
        {c.due > 0 ? <span className="rb-due">{c.due} due</span> : <span className="rb-count">done</span>}
        <span className="rb-count">{c.lines}</span>
      </button>
    );
  };
  return (
    <div className="rep-browser">
      {row('all', 'layers', 'Everything', reps, 'top')}
      {(['w', 'b'] as Side[]).map((side) => {
        const list = reps.filter((r) => r.side === side);
        if (!list.length) return null;
        const folders = [...new Set(list.map((r) => r.folder).filter((f): f is string => !!f))].sort();
        return (
          <div key={side} className="rb-group">
            {row(side, 'folder-open', `All ${sideName(side)}`, list, 'top')}
            <div className="rb-children">
              {folders.map((f) => (
                <div key={f}>
                  {row(`${side}/${f}`, 'folder', f, list.filter((r) => r.folder === f))}
                  <div className="rb-children">{list.filter((r) => r.folder === f).map((r) => row(r.id, 'file', r.name, [r]))}</div>
                </div>
              ))}
              {list.filter((r) => !r.folder).map((r) => row(r.id, 'file', r.name, [r]))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TrainOverview({
  items,
  size,
  setSize,
  onStart,
  scope,
}: {
  items: Row[];
  size: number;
  setSize: (n: number) => void;
  onStart: (it: Item[]) => void;
  scope: React.ReactNode;
}) {
  const counts = { new: 0, struggling: 0, learning: 0, known: 0 } as Record<Mastery, number>;
  for (const it of items) counts[mastery(it.p)]++;
  const [newPer, setNewPerState] = useState<number>(newPerSession);
  const setNewPer = (n: number) => {
    setNewPerState(n);
    localStorage.setItem(NEW_PER_KEY, String(n));
  };
  const [focusPick, setFocusPick] = useState<string | null>(() => localStorage.getItem(FOCUS_KEY));
  const setFocus = (g: string) => {
    setFocusPick(g);
    localStorage.setItem(FOCUS_KEY, g);
  };

  // Lines already started come back when due; lines never trained wait until their opening is the one being learned.
  const reviews = sessionOrder(items.filter((it) => it.p));
  const reviewPart = size ? reviews.slice(0, size) : reviews;
  const groups = useMemo(() => {
    const m = new Map<string, { name: string; rows: Row[]; fresh: Row[]; started: number }>();
    for (const it of items) {
      const g = groupOf(it);
      const e = m.get(g) ?? { name: g, rows: [], fresh: [], started: 0 };
      e.rows.push(it);
      if (it.p) e.started++;
      else e.fresh.push(it);
      m.set(g, e);
    }
    return [...m.values()];
  }, [items]);
  const learnable = groups.filter((g) => g.fresh.length > 0);
  // Keep going with the opening you chose; otherwise the one you're furthest into; otherwise the first.
  const byProgress = [...learnable].sort(
    (x, y) => (y.started > 0 ? y.started / y.rows.length : -1) - (x.started > 0 ? x.started / x.rows.length : -1),
  );
  const focus = learnable.find((g) => g.name === focusPick) ?? byProgress[0];
  // New lines come from the chosen opening; only when it runs out does the next one start.
  const newTake: { name: string; n: number }[] = [];
  const newPart: Row[] = [];
  for (const g of focus ? [focus, ...byProgress.filter((x) => x !== focus)] : []) {
    if (newPart.length >= newPer) break;
    const take = g.fresh.slice(0, newPer - newPart.length);
    newPart.push(...take);
    newTake.push({ name: g.name, n: take.length });
  }
  const next = [...reviewPart, ...newPart];
  const fixN = reviewPart.filter((it) => mastery(it.p) === 'struggling').length;
  const reviewN = reviewPart.length - fixN;
  const newLeft = counts.new - newPart.length;

  const upcoming = items.filter((it) => it.p && !isDue(it.p)).sort((a, b) => a.p!.due - b.p!.due)[0];
  const weak = items.filter((it) => mastery(it.p) === 'struggling');
  const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const total = items.length;
  const SEG: Mastery[] = ['known', 'learning', 'struggling', 'new'];
  const minutes = Math.max(1, Math.round(next.length * 0.5));
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

  return (
    <>
      <section className="card train-hero">
        {next.length > 0 ? (
          <div className="th-plan">
            <span className="kicker">Today’s session</span>
            <ol className="th-steps-list">
              {fixN > 0 && (
                <li>
                  <span className="mix m-struggling">{fixN}</span>
                  <span>
                    <strong>Fix {fixN === 1 ? 'a line' : 'lines'} you got wrong</strong>
                    <span className="muted small block">They come first, while the mistake is fresh.</span>
                  </span>
                </li>
              )}
              {reviewN > 0 && (
                <li>
                  <span className="mix m-learning">{reviewN}</span>
                  <span>
                    <strong>Review {plural(reviewN, 'line')} you’ve learned</strong>
                    <span className="muted small block">
                      Due today, so they stick.{reviews.length > reviewPart.length ? ` ${reviews.length - reviewPart.length} more next session.` : ''}
                    </span>
                  </span>
                </li>
              )}
              {focus && newPart.length > 0 && (
                <li>
                  <span className="mix m-new">{newPart.length}</span>
                  <span className="grow">
                    <strong>
                      {newTake.length === 1
                        ? `Learn ${plural(newPart.length, 'new line')} of ${focus.name}`
                        : newTake.length === 2
                          ? `Learn ${plural(newPart.length, 'new line')}: the last ${newTake[0].n} of ${focus.name}, then ${newTake[1].n} of ${newTake[1].name}`
                          : `Learn ${plural(newPart.length, 'new line')}: the last ${newTake[0].n} of ${focus.name}, then ${newPart.length - newTake[0].n} from other openings`}
                    </strong>
                    <span className="muted small block">
                      {focus.started} of {focus.rows.length} lines in this opening started
                      {newPart[0] ? ` · first up: ${nameLine(newPart[0].line)?.variation?.name ?? formatLine(newPart[0].line.slice(0, 6))}` : ''}
                    </span>
                    {learnable.length > 1 && (
                      <label className="th-focus">
                        <span className="muted small">Opening to learn:</span>
                        <select className="select sm" value={focus.name} onChange={(e) => setFocus(e.target.value)}>
                          {learnable.map((g) => (
                            <option key={g.name} value={g.name}>
                              {g.name} ({g.fresh.length} new)
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </span>
                </li>
              )}
            </ol>
            <div className="th-go">
              <Button variant="primary" size="lg" icon="play" onClick={() => onStart(next)}>
                Start · {plural(next.length, 'line')}
              </Button>
              <span className="muted small">About {minutes} min</span>
            </div>
            {newLeft > 0 && (
              <p className="muted small th-later">
                {newLeft} more new {newLeft === 1 ? 'line waits' : 'lines wait'} for later sessions. Learning a few at a time, one opening
                at a time, is what makes them stick.
              </p>
            )}
          </div>
        ) : (
          <div className="th-main">
            <div className="th-text">
              <span className="kicker">All caught up</span>
              <div className="th-title">Nothing to review right now</div>
              <span className="muted small">{upcoming ? `Next review ${relDue(upcoming.p)}.` : ''} Extra practice never hurts.</span>
            </div>
            <div className="th-go">
              <Button size="lg" icon="retry" onClick={() => onStart(shuffle(items).slice(0, size || items.length))}>
                Practise anyway
              </Button>
            </div>
          </div>
        )}
        <div className="th-foot">
          {scope}
          <details className="th-options">
            <summary>
              <Icon name="sliders" size={15} /> Options
            </summary>
            <div className="th-options-body">
              <div className="th-opt">
                <span className="small">Reviews per session</span>
                <div className="seg seg-sm">
                  {SIZES.map((n) => (
                    <button key={n} className={size === n ? 'active' : ''} onClick={() => setSize(n)}>
                      {n || 'All'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="th-opt">
                <span className="small">New lines per session</span>
                <div className="seg seg-sm">
                  {NEW_PER_SIZES.map((n) => (
                    <button key={n} className={newPer === n ? 'active' : ''} onClick={() => setNewPer(n)}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="th-opt">
                <span className="small">Other ways to practise</span>
                <div className="btn-row">
                  {weak.length > 0 && (
                    <Button size="sm" onClick={() => onStart(weak)}>
                      Only weak lines ({weak.length})
                    </Button>
                  )}
                  <Button size="sm" onClick={() => onStart(shuffle(items.filter((it) => it.p)).slice(0, size || items.length))} disabled={!items.some((it) => it.p)}>
                    Random mix of learned lines
                  </Button>
                </div>
              </div>
            </div>
          </details>
        </div>
      </section>

      <Section
        id="train-progress"
        title="Your progress"
        icon="chart"
        summary={`${counts.known} of ${total} known well`}
      >
        <div className="stackbar" aria-label="Progress by line">
          {SEG.map((m) => counts[m] > 0 && <span key={m} className={`sb-seg m-${m}`} style={{ flexGrow: counts[m] }} title={`${MASTERY_LABEL[m]}: ${counts[m]}`} />)}
        </div>
        <div className="stack-legend">
          {SEG.map((m) => (
            <span key={m}>
              <i className={`rl-dot m-${m}`} /> {MASTERY_LABEL[m]} <strong>{counts[m]}</strong>
            </span>
          ))}
        </div>
        <p className="small muted srs-text">
          <strong>How it works:</strong> every time you play a line without a mistake it moves up a stage and comes back later (
          {INTERVAL_DAYS.slice(1).map((d) => `${d} day${d > 1 ? 's' : ''}`).join(', ')}). A mistake sends it back to the start, so weak
          lines come back sooner. A line counts as <strong>Known well</strong> from stage 3.
        </p>
      </Section>

      <LineGroups items={items} onStart={onStart} />
    </>
  );
}

/** All lines, grouped by opening and collapsed – searchable and filterable. */
function LineGroups({ items, onStart }: { items: Row[]; onStart: (it: Item[]) => void }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'due' | Mastery>('all');
  const [open, setOpen] = useState<string[]>([]);
  const named = useMemo(
    () =>
      items.map((it) => {
        const n = nameLine(it.line);
        return { ...it, group: n?.opening.name ?? it.repName, variation: n?.variation?.name ?? '' };
      }),
    [items],
  );
  const needle = q.trim().toLowerCase();
  const visible = named.filter(
    (it) =>
      (filter === 'all' || (filter === 'due' ? isDue(it.p) : mastery(it.p) === filter)) &&
      (!needle || it.group.toLowerCase().includes(needle) || it.variation.toLowerCase().includes(needle) || it.line.join(' ').toLowerCase().includes(needle)),
  );
  const groups = new Map<string, typeof visible>();
  for (const it of visible) groups.set(it.group, [...(groups.get(it.group) ?? []), it]);
  const list = [...groups.entries()].sort((a, b) => b[1].filter((x) => isDue(x.p)).length - a[1].filter((x) => isDue(x.p)).length || a[0].localeCompare(b[0]));
  const forceOpen = !!needle || list.length === 1;
  const FILTERS: [typeof filter, string][] = [
    ['all', 'All'],
    ['due', 'Due'],
    ['struggling', 'Needs practice'],
    ['new', 'Not trained'],
    ['known', 'Known well'],
  ];

  return (
    <Section id="train-lines" title="All your lines" icon="layers" summary={`${items.length} lines in ${new Set(named.map((n) => n.group)).size} openings`}>
      <div className="lines-tools">
        <label className="search search-sm">
          <Icon name="search" size={15} />
          <input placeholder="Search an opening or move…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search lines" />
        </label>
        <div className="chips chips-scroll">
          {FILTERS.map(([k, l]) => (
            <button key={k} className={`chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {list.length === 0 && <p className="muted small">No lines match.</p>}
      <div className="line-groups">
        {list.map(([g, rows]) => {
          const isOpen = forceOpen || open.includes(g);
          const due = rows.filter((r) => isDue(r.p)).length;
          const c = { known: 0, learning: 0, struggling: 0, new: 0 } as Record<Mastery, number>;
          rows.forEach((r) => c[mastery(r.p)]++);
          return (
            <div key={g} className={`lg ${isOpen ? 'open' : ''}`}>
              <div className="lg-head">
                <button className="lg-toggle" onClick={() => setOpen(isOpen ? open.filter((x) => x !== g) : [...open, g])} aria-expanded={isOpen}>
                  <Icon name={isOpen ? 'down' : 'right'} size={14} />
                  <span className="lg-text">
                    <strong className="clamp-1">{g}</strong>
                    <span className="lg-bar">
                      {(['known', 'learning', 'struggling', 'new'] as Mastery[]).map(
                        (m) => c[m] > 0 && <span key={m} className={`sb-seg m-${m}`} style={{ flexGrow: c[m] }} />,
                      )}
                    </span>
                  </span>
                  <span className="lg-meta">
                    {due > 0 && <span className="rb-due">{due} due</span>}
                    <span className="rb-count">{rows.length}</span>
                  </span>
                </button>
                <button className="icon-btn" onClick={() => onStart(rows)} aria-label={`Practise all ${g} lines`} title={`Practise these ${rows.length} lines`}>
                  <Icon name="play" size={16} />
                </button>
              </div>
              {isOpen && (
                <div className="lg-rows">
                  {rows.map((it) => (
                    <div key={it.repId + it.line.join(' ')} className="lg-row">
                      <i className={`rl-dot m-${mastery(it.p)}`} title={MASTERY_LABEL[mastery(it.p)]} />
                      <div className="lg-info">
                        <span className="clamp-1 small strong">{it.variation || it.repName}</span>
                        <span className="mono xsmall muted clamp-1">{formatLine(it.line)}</span>
                      </div>
                      <span className={`xsmall nowrap ${isDue(it.p) ? 'due-now' : 'muted'}`}>{relDue(it.p)}</span>
                      <button className="icon-btn" onClick={() => onStart([it])} aria-label="Practise this line" title="Practise this line">
                        <Icon name="target" size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------------- */

interface Result {
  item: Item;
  pass: boolean;
  mistakes: number;
}

interface SavedSession {
  queue: Item[];
  idx: number;
  results: Result[];
  requeued: string[];
}
const RESUME_KEY = 'train';

function Session({ items, saved, onExit }: { items: Item[]; saved?: SavedSession | null; onExit: (finished: boolean) => void }) {
  useFocusMode(true);
  const [queue, setQueue] = useState(saved?.queue ?? items);
  // Stage before this run, so the result can say whether the line moved up.
  const [prevBox, setPrevBox] = useState<number | undefined>(undefined);
  const [idx, setIdx] = useState(saved?.idx ?? 0);
  const [ply, setPly] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [wrongHere, setWrongHere] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'bad' | 'info' | 'good'; text: string } | null>(null);
  const [flash, setFlash] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Result[]>(saved?.results ?? []);
  const [recorded, setRecorded] = useState(false);
  const requeued = useRef(new Set<string>(saved?.requeued ?? []));
  // First time with a line (new, imported, or newly extended): show it with arrows before quizzing.
  const needsGuide = (it?: Item) => {
    if (!it) return false;
    const pr = getState().training[trainKey(it.repId, it.line)];
    return !pr || !!pr.guide;
  };
  const [guided, setGuided] = useState(() => needsGuide((saved?.queue ?? items)[saved?.idx ?? 0]));

  const item = queue[idx];
  const sans = item?.line ?? [];
  const N = sans.length;
  const side = item?.side ?? 'w';
  const rep: Repertoire | undefined = getState().repertoires.find((r) => r.id === item?.repId);
  const shown = sans.slice(0, ply);
  const fen = fenAfter(shown);
  const done = ply >= N;
  const yourTurn = !done && sideAtPly(ply) === side;
  const finished = idx >= queue.length;

  // Keep your place: a recorded line counts as done, so coming back starts at the next one.
  useEffect(() => {
    if (finished) {
      clearResume(RESUME_KEY);
      endActivity('train');
      return;
    }
    writeResume<SavedSession>(RESUME_KEY, { queue, idx: recorded ? idx + 1 : idx, results, requeued: [...requeued.current] });
    noteActivity({ kind: 'train', title: 'Opening lines session', detail: `Line ${Math.min(idx + 1, queue.length)} of ${queue.length}`, href: '#/train/lines?s=1' });
  }, [queue, idx, results, recorded, finished]);

  // Opponent auto-moves
  useEffect(() => {
    if (finished || done || yourTurn) return;
    const t = setTimeout(() => setPly((p) => p + 1), (guided ? (ply === 0 ? 700 : 1000) : ply === 0 ? 500 : 550) * replyFactor());
    return () => clearTimeout(t);
  }, [finished, done, yourTurn, ply, guided]);

  // In the guided run, show the note on each move as it's played.
  useEffect(() => {
    if (!guided || !rep || ply === 0) return;
    const note = findNode(rep.root, sans.slice(0, ply))?.comment;
    setFeedback(note ? { tone: 'good', text: note } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guided, ply]);

  // Record result at the end of a line
  useEffect(() => {
    if (!item || !done || recorded || guided) return;
    const pass = mistakes === 0 && !revealed;
    setPrevBox(getState().training[trainKey(item.repId, item.line)]?.box);
    recordResult(item.repId, item.line, pass);
    setRecorded(true);
    setResults((r) => [...r, { item, pass, mistakes }]);
    const k = item.repId + '|' + item.line.join(' ');
    if (!pass && !requeued.current.has(k)) {
      requeued.current.add(k);
      setQueue((q) => [...q, item]);
    }
  }, [done, recorded, item, mistakes, revealed]);

  // Sounds: a chime for each finished line, a bigger one for the whole session.
  useEffect(() => {
    if (!item || !done || guided) return;
    if (mistakes === 0 && !revealed) playSound('solved');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  useEffect(() => {
    if (finished && queue.length) playSound('complete');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  useEffect(() => {
    if (!Object.keys(flash).length) return;
    const t = setTimeout(() => setFlash({}), 650);
    return () => clearTimeout(t);
  }, [flash]);

  const nextLine = () => {
    setGuided(requeued.current.has(queue[idx + 1] ? queue[idx + 1].repId + '|' + queue[idx + 1].line.join(' ') : '') ? false : needsGuide(queue[idx + 1]));
    setIdx((i) => i + 1);
    setPly(0);
    setMistakes(0);
    setWrongHere(0);
    setRevealed(false);
    setFeedback(null);
    setRecorded(false);
  };
  const fromMemory = () => {
    setGuided(false);
    setPly(0);
    setMistakes(0);
    setWrongHere(0);
    setRevealed(false);
    setFeedback(null);
    setRecorded(false);
  };
  const retryLine = () => {
    setPly(0);
    setMistakes(0);
    setWrongHere(0);
    setRevealed(false);
    setFeedback(null);
    setRecorded(false);
    setResults((r) => r.slice(0, -1));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && done && !finished) {
        e.preventDefault();
        if (guided) fromMemory();
        else nextLine();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (finished) {
    const passed = results.filter((r) => r.pass).length;
    const uniqueFailed = new Set(results.filter((r) => !r.pass).map((r) => r.item.line.join(' '))).size;
    return (
      <div className="session-done card">
        <div className="complete-icon big">
          <Icon name="check" size={28} />
        </div>
        <h1 className="h2">Session complete</h1>
        <p className="lead">
          {passed} of {results.length} run{results.length !== 1 ? 's' : ''} without a mistake.
          {uniqueFailed > 0 && ` ${uniqueFailed} line${uniqueFailed > 1 ? 's' : ''} will come back sooner for more practice.`}
        </p>
        <div className="result-list">
          {results.map((r, i) => (
            <div key={i} className="row-gap">
              <Icon name={r.pass ? 'check' : 'x'} size={15} className={r.pass ? 'ok-text' : 'bad-text'} />
              <span className="mono small">{formatLine(r.item.line)}</span>
              {!r.pass && <span className="muted small">({r.mistakes} mistake{r.mistakes !== 1 ? 's' : ''})</span>}
            </div>
          ))}
        </div>
        <div className="btn-row center">
          <Button variant="primary" onClick={() => onExit(true)}>
            Back to overview
          </Button>
        </div>
      </div>
    );
  }

  const onMove = (from: string, to: string) => {
    if (!yourTurn) return false;
    const r = tryMove(fen, from, to);
    if (!r) return false;
    if (r.san === sans[ply]) {
      setFlash({ [to]: 'hl-good' });
      playSound('correct');
      setPly(ply + 1);
      setWrongHere(0);
      setRevealed((v) => v);
      if (!guided) {
        const note = rep ? findNode(rep.root, sans.slice(0, ply + 1))?.comment : undefined;
        setFeedback(note ? { tone: 'good', text: note } : null);
      }
      return true;
    }
    if (guided) {
      setFlash({ [to]: 'hl-bad' });
      playSound('wrong');
      setFeedback({ tone: 'info', text: `This line plays ${sans[ply]} here – follow the blue arrow.` });
      return false;
    }
    const node = rep ? findNode(rep.root, shown) : null;
    if (node?.children.some((c) => c.san === r.san)) {
      setFeedback({ tone: 'info', text: `${r.san} is also in your repertoire, but this line continues differently. Try your other move.` });
      return false;
    }
    setMistakes((m) => m + 1);
    setWrongHere((w) => w + 1);
    setFlash({ [to]: 'hl-bad' });
    playSound('wrong');
    setFeedback({
      tone: 'bad',
      text: `${r.san} isn’t in your repertoire here.${wrongHere + 1 >= 2 ? ' The correct move is shown on the board.' : ' Try again.'}`,
    });
    if (wrongHere + 1 >= 2) setRevealed(true);
    return false;
  };

  const shapes: DrawShape[] = [];
  if (guided && rep && ply > 0) shapes.push(...parseShapes(findNode(rep.root, shown)?.shapes));
  if (yourTurn && (revealed || guided)) {
    const sq = sanSquares(fen, sans[ply]);
    if (sq) shapes.push({ orig: sq[0] as Key, dest: sq[1] as Key, brush: 'paleBlue' });
  }

  const pass = mistakes === 0 && !revealed;
  const p = getState().training[trainKey(item.repId, item.line)];
  const named = positionName(nameLine(sans));
  const progressPct = (idx / queue.length) * 100;
  const opp = sideName(side === 'w' ? 'b' : 'w');

  return (
    <div className="session">
      <SessionBar title="Opening lines" detail={`Line ${idx + 1} of ${queue.length}`} progress={progressPct / 100} onEnd={() => onExit(false)} />

      <div className="board-layout">
        <div className="board-col">
          <Board fen={fen} orientation={side} movable={yourTurn ? side : null} onMove={onMove} lastMove={lastMoveSquares(shown)} shapes={shapes} highlights={flash} />
        </div>
        <div className="side-col">
          <div className="card tight">
            <div className="row-gap">
              <SideBadge side={side} />
              <span className="muted small">{item.repName}</span>
            </div>
            <h2 className="h3">{named || 'Your line'}</h2>
            <div className="mono small line-progress">
              {shown.length ? formatLine(shown) : <span className="muted">Waiting for the first move…</span>}
            </div>
          </div>

          <div className="card tight">
            {guided && !done && (
              <div className="kicker guide-kicker">
                <Icon name="bulb" size={15} /> First time with this line – follow the arrows. Next you’ll play it from memory.
              </div>
            )}
            {guided && done ? (
              <div className="line-result pass">
                <div className="complete-head">
                  <span className="complete-icon">
                    <Icon name="eye" size={18} />
                  </span>
                  <div>
                    <strong>You’ve seen the line</strong>
                    <div className="muted small">Now play it again without arrows – {opp}’s moves stay the same.</div>
                  </div>
                </div>
                <div className="btn-row">
                  <Button variant="primary" icon="target" onClick={fromMemory}>
                    Play it from memory <span className="kbd">Enter</span>
                  </Button>
                  <Button
                    variant="ghost"
                    icon="retry"
                    onClick={() => {
                      setPly(0);
                      setFeedback(null);
                    }}
                  >
                    Show it again
                  </Button>
                </div>
              </div>
            ) : !done ? (
              <div className="prompt big">
                {yourTurn && guided ? (
                  <>
                    <span>
                      <strong>Your move:</strong> play <span className="mono strong">{sans[ply]}</span> <span className="muted">along the blue arrow.</span>
                    </span>
                    <Button size="sm" variant="ghost" onClick={fromMemory}>
                      I know it – quiz me
                    </Button>
                  </>
                ) : yourTurn ? (
                  <>
                    <span>
                      <strong>Your move.</strong> What do you play here as {sideName(side)}?
                    </span>
                    {!revealed && (
                      <Button size="sm" variant="ghost" icon="eye" onClick={() => setRevealed(true)}>
                        Show answer
                      </Button>
                    )}
                  </>
                ) : (
                  <span className="muted">
                    <span className="typing" /> {opp} is playing…
                  </span>
                )}
              </div>
            ) : (
              <div className={`line-result ${pass ? 'pass' : 'fail'}`}>
                <div className="complete-head">
                  <span className={`complete-icon ${pass ? '' : 'warn'}`}>
                    <Icon name={pass ? 'check' : 'retry'} size={18} />
                  </span>
                  <div>
                    <strong>{pass ? 'Perfect – line complete' : 'Line complete'}</strong>
                    <div className="muted small">
                      {pass
                        ? (p?.box ?? 1) > (prevBox ?? 0)
                          ? `Moved up to stage ${p?.box ?? 1}. Next review ${relDue(p)}.`
                          : `It wasn’t due yet, so it stays at stage ${p?.box ?? 0}. Next review ${relDue(p)}.`
                        : `${mistakes ? `${mistakes} mistake${mistakes > 1 ? 's' : ''}` : 'Answer revealed'} – it goes back to stage 0${
                            requeued.current.has(item.repId + '|' + item.line.join(' ')) && idx < queue.length - 1 ? ' and you’ll see it again in this session' : ''
                          }.`}
                    </div>
                  </div>
                </div>
                <div className="btn-row">
                  <Button variant="primary" iconRight="right" onClick={nextLine}>
                    {idx + 1 < queue.length ? 'Next line' : 'Finish'} <span className="kbd">Enter</span>
                  </Button>
                  <Button variant="ghost" icon="retry" onClick={retryLine}>
                    Try again
                  </Button>
                </div>
              </div>
            )}

            {feedback && !done && (
              <div className={`feedback ${feedback.tone}`}>
                <Icon name={feedback.tone === 'bad' ? 'alert' : feedback.tone === 'good' ? 'bulb' : 'info'} size={16} />
                <div className="grow">{feedback.tone === 'good' ? <><strong>{guided ? 'Note:' : 'Your note:'}</strong> {feedback.text}</> : feedback.text}</div>
              </div>
            )}
          </div>

          <div className="card tight small muted">
            <div className="row-gap">
              <MasteryBadge m={mastery(p)} /> <Stage p={p} />
            </div>
            <p style={{ marginTop: 8 }}>
              Play the move from your repertoire. A mistake lets you retry; after two wrong tries the answer is shown.
              Only clean runs move a line to the next review stage.
            </p>
            <a className="link" href={href(`/repertoire/${item.repId}`)}>
              Edit this repertoire
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
