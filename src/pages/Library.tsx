import { useMemo, useState } from 'react';
import { OPENINGS } from '../data/openings';
import { getLesson } from '../data/lessons';
import { Board } from '../components/Board';
import { EmptyState, Icon, SideBadge, Tag, Button } from '../components/ui';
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

  const reset = () => {
    setQ('');
    setSide('all');
    setLevel('all');
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Opening library</h1>
          <p className="lead">
            {OPENINGS.length} openings with {OPENINGS.reduce((a, o) => a + o.variations.length, 0)} variations. Each has an
            interactive lesson.
          </p>
        </div>
      </div>

      <div className="filters">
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
              ['w', 'For White'],
              ['b', 'For Black'],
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
      ) : (
        <div className="grid cols-3 library-grid">
          {list.map((o) => {
            const sans = o.moves.split(' ');
            const lesson = getLesson(o.id);
            const done = lessons[o.id]?.completed.length ?? 0;
            const total = lesson?.chapters.length ?? 0;
            return (
              <a key={o.id} href={`#/opening/${o.id}`} className="card card-link opening-card">
                <div className="opening-card-board">
                  <Board preview fen={fenAfter(sans)} orientation={o.side} lastMove={lastMoveSquares(sans)} />
                </div>
                <div className="opening-card-body">
                  <div className="row-gap">
                    <SideBadge side={o.side} />
                    <Tag tone="muted">{o.level}</Tag>
                    <span className="muted small">{o.eco}</span>
                  </div>
                  <div className="card-title">{o.name}</div>
                  <div className="mono small muted">{formatLine(sans)}</div>
                  <p className="muted clamp-2">{o.summary}</p>
                  <div className="card-foot">
                    <span className="small">{o.variations.length} variations</span>
                    {total > 0 && (
                      <span className={`small ${done === total ? 'ok-text' : 'muted'}`}>
                        {done === total ? (
                          <>
                            <Icon name="check" size={14} /> Lesson complete
                          </>
                        ) : done > 0 ? (
                          `${done}/${total} chapters done`
                        ) : (
                          `${total}-chapter lesson`
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
