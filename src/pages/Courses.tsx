import { useMemo, useState } from 'react';
import { COURSES, COURSE_KIND, type Course } from '../data/courses';
import { getOpening } from '../data/openings';
import { Button, EmptyState, Icon, SideBadge, Tag } from '../components/ui';
import type { Side } from '../lib/chess';
import { PgnImportDialog } from './Studies';

const studyUrl = (c: Course) => `https://lichess.org/study/${c.id}`;

export function CoursesPage() {
  const [side, setSide] = useState<'all' | Side>('all');
  const [kind, setKind] = useState<'all' | Course['kind']>('all');
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    const order: Course['kind'][] = ['repertoire', 'mainline', 'answer', 'ideas', 'weapon'];
    return [...COURSES].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).filter(
      (c) =>
        (side === 'all' || c.side === side) &&
        (kind === 'all' || c.kind === kind) &&
        (!n || [c.title, c.author, c.account, c.about, ...c.openings.map((o) => getOpening(o)?.name ?? '')].join(' ').toLowerCase().includes(n)),
    );
  }, [side, kind, q]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Free courses by strong players</h1>
          <p className="lead">
            Opening studies written by titled players (GM, IM, FM, NM) and shared for free on Lichess. Bring one in to read it,
            or add it straight to a repertoire and train it.
          </p>
        </div>
      </div>

      <div className="card tight courses-tip">
        <Icon name="bulb" size={18} />
        <div className="small">
          <strong>Want lines you’ll actually meet?</strong> Start with a <em>full repertoire</em> or <em>main-line</em> course.
          After adding one to a repertoire, open its <strong>Lines</strong> tab and press <strong>How common are they?</strong> –
          each line is checked against real games, so you can skip the ones opponents almost never play.
        </div>
      </div>

      <div className="filters courses-filters">
        <label className="search">
          <Icon name="search" size={17} />
          <input placeholder="Search by opening or author…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search courses" />
        </label>
        <div className="seg">
          {(['all', 'w', 'b'] as const).map((s) => (
            <button key={s} className={side === s ? 'active' : ''} onClick={() => setSide(s)}>
              {s === 'all' ? 'All' : s === 'w' ? 'For White' : 'For Black'}
            </button>
          ))}
        </div>
        <select className="select" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Kind of course">
          <option value="all">All kinds</option>
          {(Object.keys(COURSE_KIND) as Course['kind'][]).map((k) => (
            <option key={k} value={k}>
              {COURSE_KIND[k].label}
            </option>
          ))}
        </select>
      </div>

      {list.length === 0 ? (
        <EmptyState icon="search" title="No course matches">
          Try another opening name, or clear the filters.
        </EmptyState>
      ) : (
        <div className="course-grid">
          {list.map((c) => (
            <CourseCard key={c.id} c={c} />
          ))}
        </div>
      )}

      <p className="muted small courses-note">
        These studies belong to their authors and are hosted by Lichess; nothing is copied into this site. Importing fetches the
        study from Lichess into your own browser. Titles are as shown on Lichess when this list was made.
      </p>
    </div>
  );
}

export function CourseCard({ c, compact }: { c: Course; compact?: boolean }) {
  const [importing, setImporting] = useState<null | 'study' | 'repertoire'>(null);
  const k = COURSE_KIND[c.kind];
  return (
    <div className={`card course-card ${compact ? 'compact' : ''}`}>
      <div className="row-gap wrap">
        <SideBadge side={c.side} />
        <Tag tone={k.common ? 'accent' : 'muted'}>{k.label}</Tag>
        {c.staffPick && <Tag tone="muted">Lichess staff pick</Tag>}
      </div>
      <div className="course-title">{c.title}</div>
      <div className="course-author small">
        <span className="title-badge">{c.authorTitle}</span> {c.author}
        {c.author.toLowerCase() !== c.account.toLowerCase() && <span className="muted"> ({c.account} on Lichess)</span>}
      </div>
      <p className="small muted course-about">{c.about}</p>
      {!k.common && <p className="small warn-text course-warn">{k.note}</p>}
      {!compact && c.openings.length > 0 && (
        <div className="row-gap wrap small">
          {c.openings.map((o) => (
            <a key={o} href={`#/opening/${o}`} className="chip">
              {getOpening(o)?.name ?? o}
            </a>
          ))}
        </div>
      )}
      {c.noDownload ? (
        <div className="course-actions">
          <p className="small muted no-margin">The author only allows reading it on Lichess.</p>
          <a className="btn btn-sm" href={studyUrl(c)} target="_blank" rel="noreferrer">
            Read on Lichess <Icon name="external" size={14} />
          </a>
        </div>
      ) : (
        <div className="btn-row course-actions">
          <Button size="sm" variant="primary" icon="plus" onClick={() => setImporting('repertoire')}>
            Add to repertoire
          </Button>
          <Button size="sm" icon="book" onClick={() => setImporting('study')}>
            Read here
          </Button>
          <a className="icon-btn" href={studyUrl(c)} target="_blank" rel="noreferrer" title="Open on Lichess" aria-label="Open on Lichess">
            <Icon name="external" size={16} />
          </a>
        </div>
      )}
      {importing && <PgnImportDialog mode={importing} presetLink={studyUrl(c)} presetName={c.title} onClose={() => setImporting(null)} />}
    </div>
  );
}
