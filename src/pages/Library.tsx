import { useMemo, useState } from 'react';
import { OPENINGS } from '../data/openings';
import { getLesson } from '../data/lessons';
import { Board } from '../components/Board';
import { EmptyState, Icon, Section, Tag, Button } from '../components/ui';
import type { Opening } from '../data/types';
import { fenAfter, formatLine, lastMoveSquares, type Side } from '../lib/chess';
import { useStore } from '../lib/store';

type SideFilter = 'all' | Side;
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;

export function LibraryPage() {
  const [q, setQ] = useState('');
  const [side, setSide] = useState<SideFilter>('all');
  const [level, setLevel] = useState<string>('all');
  const lessons = useStore((s) => s.lessons);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return OPENINGS.filter((o) => {
      if (side !== 'all' && o.side !== side) return false;
      if (level !== 'all' && o.level !== level) return false;
      if (!needle) return true;
      const hay = [o.name, o.eco, o.family, o.moves, ...o.variations.map((v) => `${v.name} ${v.eco}`)].join(' ').toLowerCase();
      return hay.includes(needle);
    });
  }, [q, side, level]);

  const filtering = !!q.trim() || level !== 'all';
  // Openings whose lesson you've started – shown first so you can pick up where you left off.
  const mine = list.filter((o) => lessons[o.id]?.lastChapter || (lessons[o.id]?.completed.length ?? 0) > 0);

  const reset = () => {
    setQ('');
    setSide('all');
    setLevel('all');
  };

  return (
    <div className="page library-page">
      <div className="page-head compact">
        <div>
          <h1>Opening library</h1>
          <p className="lead">
            {OPENINGS.length} openings, each with a guided lesson. Open a group, or search by name.
          </p>
        </div>
      </div>

      <div className="filters lib-filters">
        <label className="search">
          <Icon name="search" size={17} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search openings, variations or ECO codes" aria-label="Search openings" />
          {q && (
            <button className="icon-btn tiny" onClick={() => setQ('')} aria-label="Clear search">
              <Icon name="x" size={14} />
            </button>
          )}
        </label>
        <div className="seg" role="group" aria-label="Filter by side">
          {(
            [
              ['all', 'All'],
              ['w', 'White'],
              ['b', 'Black'],
            ] as [SideFilter, string][]
          ).map(([v, l]) => (
            <button key={v} className={side === v ? 'active' : ''} onClick={() => setSide(v)}>
              {l}
            </button>
          ))}
        </div>
        <select className="select" value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Filter by level">
          <option value="all">All levels</option>
          {LEVELS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </div>

      {list.length === 0 ? (
        <EmptyState icon="search" title="No openings match" action={<Button onClick={reset}>Clear filters</Button>}>
          Try a different name, an ECO code such as “B12”, or clear the filters.
        </EmptyState>
      ) : filtering ? (
        <>
          <p className="muted small lib-count">
            {list.length} opening{list.length !== 1 ? 's' : ''} found
          </p>
          <div className="lib-rows">
            {list.map((o) => (
              <OpeningRow key={o.id} o={o} />
            ))}
          </div>
        </>
      ) : (
        <div className="lib-groups">
          {mine.length > 0 && (
            <Section id="lib-mine" title="Your lessons" icon="play" summary={`${mine.length} started`} defaultOpen>
              <div className="lib-rows">
                {mine.map((o) => (
                  <OpeningRow key={o.id} o={o} />
                ))}
              </div>
            </Section>
          )}
          {GROUPS.filter((g) => side === 'all' || g.side === side).map((g) => {
            const items = list.filter(g.test);
            if (!items.length) return null;
            return (
              <Section
                key={g.id}
                id={`lib-${g.id}`}
                title={
                  <span className="lib-group-t">
                    <span className={`dot side-${g.side}`} /> {g.title}
                  </span>
                } summary={`${items.length} openings`} defaultOpen={!mine.length && g.id === 'w-e4'}>
                <div className="lib-rows">
                  {items.map((o) => (
                    <OpeningRow key={o.id} o={o} />
                  ))}
                </div>
              </Section>
            );
          })}
        </div>
      )}
    </div>
  );
}

const first = (o: Opening) => o.moves.split(' ')[0];
const GROUPS: { id: string; side: Side; title: string; hint: string; test: (o: Opening) => boolean }[] = [
  { id: 'w-e4', side: 'w', title: 'White · starting 1.e4', hint: 'open, active games', test: (o) => o.side === 'w' && first(o) === 'e4' },
  { id: 'w-other', side: 'w', title: 'White · 1.d4, 1.c4 and others', hint: 'calmer, strategic games', test: (o) => o.side === 'w' && first(o) !== 'e4' },
  { id: 'b-e4', side: 'b', title: 'Black · against 1.e4', hint: 'your answer to 1.e4', test: (o) => o.side === 'b' && first(o) === 'e4' },
  { id: 'b-d4', side: 'b', title: 'Black · against 1.d4 and others', hint: 'your answer to 1.d4, 1.c4…', test: (o) => o.side === 'b' && first(o) !== 'e4' },
];

function OpeningRow({ o }: { o: Opening }) {
  const lessons = useStore((s) => s.lessons);
  const sans = o.moves.split(' ');
  const lesson = getLesson(o.id);
  const done = lessons[o.id]?.completed.length ?? 0;
  const total = lesson?.chapters.length ?? 0;
  return (
    <a href={`#/opening/${o.id}`} className="lib-row">
      <div className="lib-row-board">
        <Board preview fen={fenAfter(sans)} orientation={o.side} lastMove={lastMoveSquares(sans)} />
      </div>
      <div className="lib-row-body">
        <div className="lib-row-title">{o.name}</div>
        <div className="mono xsmall muted clamp-1">{formatLine(sans)}</div>
        <p className="muted small clamp-1 lib-row-sum">{o.summary}</p>
        <div className="lib-row-meta">
          <Tag tone="muted">{o.level}</Tag>
          {total > 0 && (
            <span className={`xsmall ${done === total ? 'ok-text' : done > 0 ? 'eg-accent' : 'muted'}`}>
              {done === total ? (
                <>
                  <Icon name="check" size={12} /> Lesson done
                </>
              ) : done > 0 ? (
                `${done}/${total} chapters`
              ) : (
                `${total} chapter${total > 1 ? 's' : ''}`
              )}
            </span>
          )}
        </div>
      </div>
      <Icon name="right" size={16} className="ht-arrow" />
    </a>
  );
}
