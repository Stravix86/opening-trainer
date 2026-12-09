import { useMemo, useState } from 'react';
import { getOpening } from '../data/openings';
import { getLesson } from '../data/lessons';
import type { Variation } from '../data/types';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { AddToRepertoireDialog } from '../components/AddToRepertoire';
import { StatsExplainer } from '../components/ExplorerPanel';
import { Button, Dots, EmptyState, GamesCount, Icon, InfoTip, LinkButton, ResultBar, SideBadge, Spinner, Tag } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares } from '../lib/chess';
import { MIN_RELIABLE_GAMES, useMasters } from '../lib/explorer';
import { href, movesParam } from '../lib/router';
import { useStore } from '../lib/store';
import { SourceList } from './Sources';

type SortKey = 'default' | 'theory' | 'difficulty' | 'straightforward' | 'surprise';

const FACTORS: { key: keyof Variation['ratings']; label: string; help: string; goodHigh: boolean }[] = [
  { key: 'theory', label: 'Theory to learn', help: 'How many concrete moves you need to memorize. More dots = more theory.', goodHigh: false },
  { key: 'difficulty', label: 'Difficulty', help: 'How hard the ideas and typical positions are to understand. More dots = harder.', goodHigh: false },
  { key: 'straightforward', label: 'Easy to play', help: 'How easy it is to find good moves once you leave your preparation. More dots = easier.', goodHigh: true },
  { key: 'surprise', label: 'Surprise value', help: 'How likely a typical opponent is to be unprepared. More dots = more surprising.', goodHigh: true },
];

function VariationResults({ moves }: { moves: string }) {
  const st = useMasters(fenAfter(moves.split(' ')));
  if (st.status === 'loading' || st.status === 'idle') return <Spinner />;
  if (st.status === 'error')
    return (
      <button className="link small" onClick={st.retry} title={st.error.message}>
        Unavailable · retry
      </button>
    );
  const d = st.data!;
  if (!d.total) return <span className="muted small">No master games</span>;
  return (
    <div className={`var-results ${d.total < MIN_RELIABLE_GAMES ? 'small-sample' : ''}`}>
      <ResultBar white={d.white} draws={d.draws} black={d.black} compact />
      <span className="muted small">
        <GamesCount n={d.total} /> games{d.total < MIN_RELIABLE_GAMES ? ' · small sample' : ''}
      </span>
    </div>
  );
}

export function OpeningPage({ id }: { id?: string }) {
  const opening = id ? getOpening(id) : undefined;
  const lesson = opening ? getLesson(opening.id) : undefined;
  const progress = useStore((s) => (opening ? s.lessons[opening.id] : undefined));
  const [selId, setSelId] = useState<string>(opening?.variations[0]?.id ?? '');
  const [sort, setSort] = useState<SortKey>('default');
  const [ply, setPly] = useState<number | null>(null);
  const [adding, setAdding] = useState<Variation | null>(null);

  const sel = opening?.variations.find((v) => v.id === selId) ?? opening?.variations[0];
  const sans = useMemo(() => sel?.moves.split(' ') ?? [], [sel]);
  const shown = ply ?? sans.length;

  useArrowKeys({
    prev: () => setPly(Math.max(0, shown - 1)),
    next: () => setPly(Math.min(sans.length, shown + 1)),
    first: () => setPly(0),
    last: () => setPly(sans.length),
  });

  if (!opening)
    return (
      <div className="page narrow">
        <EmptyState icon="book" title="Opening not found" action={<LinkButton href="#/library">Back to the library</LinkButton>}>
          This opening doesn’t exist or the link is out of date.
        </EmptyState>
      </div>
    );

  const sorted = [...opening.variations];
  if (sort !== 'default') {
    const f = FACTORS.find((x) => x.key === sort)!;
    sorted.sort((a, b) => (f.goodHigh ? b.ratings[sort] - a.ratings[sort] : a.ratings[sort] - b.ratings[sort]));
  }

  const done = progress?.completed.length ?? 0;
  const total = lesson?.chapters.length ?? 0;
  const firstUndone = lesson?.chapters.find((c) => !progress?.completed.includes(c.id));
  const resumeChapter = progress?.lastChapter ?? firstUndone?.id;

  const selectVariation = (v: Variation) => {
    setSelId(v.id);
    setPly(null);
    // On narrow screens the preview board is above the list – bring it into view.
    if (window.innerWidth < 900) document.querySelector('.opening-board')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const shownSans = sans.slice(0, shown);

  return (
    <div className="page">
      <nav className="crumbs" aria-label="Breadcrumb">
        <a href="#/library">Library</a>
        <Icon name="right" size={14} />
        <span>{opening.name}</span>
      </nav>

      <div className="opening-head">
        <div>
          <div className="row-gap">
            <SideBadge side={opening.side} />
            <Tag tone="muted">{opening.level}</Tag>
            <span className="muted small">
              {opening.family} · ECO {opening.eco}
            </span>
          </div>
          <h1>{opening.name}</h1>
          <p className="lead">{opening.summary}</p>
        </div>
        <div className="opening-cta">
          {lesson && (
            <LinkButton
              variant="primary"
              size="lg"
              icon="play"
              href={href(`/lesson/${opening.id}`, { chapter: done > 0 ? resumeChapter : undefined })}
            >
              {done === 0 ? 'Start the lesson' : done === total ? 'Review the lesson' : 'Continue the lesson'}
            </LinkButton>
          )}
          {total > 0 && (
            <div className="progress-line">
              <div className="progress">
                <i style={{ transform: `scaleX(${done / total})` }} />
              </div>
              <span className="muted small">
                {done}/{total} chapters
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="opening-layout">
        <div className="opening-board" style={{ scrollMarginTop: 72 }}>
          <Board fen={fenAfter(shownSans)} orientation={opening.side} lastMove={lastMoveSquares(shownSans)} />
          <div className="board-controls">
            <button className="icon-btn" onClick={() => setPly(0)} aria-label="First move">
              <Icon name="first" />
            </button>
            <button className="icon-btn" onClick={() => setPly(Math.max(0, shown - 1))} aria-label="Previous move">
              <Icon name="left" />
            </button>
            <button className="icon-btn" onClick={() => setPly(Math.min(sans.length, shown + 1))} aria-label="Next move">
              <Icon name="right" />
            </button>
            <button className="icon-btn" onClick={() => setPly(sans.length)} aria-label="Last move">
              <Icon name="last" />
            </button>
          </div>
          {sel && (
            <div className="card preview-card">
              <div className="preview-title">
                <strong>{sel.name}</strong>
                <span className="muted small">ECO {sel.eco}</span>
              </div>
              <MoveList sans={sans} ply={shown} onSelect={setPly} />
              <p className="small">{sel.summary}</p>
              <div className="btn-row">
                {sel.chapter ? (
                  <LinkButton variant="primary" size="sm" icon="play" href={href(`/lesson/${opening.id}`, { chapter: sel.chapter })}>
                    Learn this line
                  </LinkButton>
                ) : (
                  <span className="muted small">Not covered by a lesson chapter yet.</span>
                )}
                <Button size="sm" icon="plus" onClick={() => setAdding(sel)}>
                  Add to repertoire
                </Button>
                <LinkButton size="sm" variant="ghost" icon="compass" href={href('/explorer', { moves: movesParam(sans) })}>
                  Explore
                </LinkButton>
              </div>
            </div>
          )}
        </div>

        <div className="opening-main">
          <section className="card">
            <h2 className="h3">Key ideas</h2>
            <ul className="ideas">
              {opening.ideas.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </section>

          <section className="card">
            <div className="panel-head">
              <h2 className="h3">Compare variations</h2>
              <label className="sort">
                <span className="muted small">Sort by</span>
                <select className="select sm" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                  <option value="default">Main lines first</option>
                  <option value="theory">Least theory</option>
                  <option value="difficulty">Easiest to learn</option>
                  <option value="straightforward">Easiest to play</option>
                  <option value="surprise">Most surprising</option>
                </select>
              </label>
            </div>
            <p className="muted small">
              Ratings are our editorial judgement (not statistics) to help you compare. Results and game counts come from
              real master games.{' '}
              <InfoTip>
                <StatsExplainer />
              </InfoTip>
            </p>

            <div className="var-list">
              <div className="var-row var-header" aria-hidden>
                <span>Variation</span>
                {FACTORS.map((f) => (
                  <span key={f.key} title={f.help}>
                    {f.label}
                  </span>
                ))}
                <span>Master results &amp; how common</span>
              </div>
              {sorted.map((v) => (
                <div
                  key={v.id}
                  className={`var-row ${sel?.id === v.id ? 'selected' : ''}`}
                  onClick={() => selectVariation(v)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && selectVariation(v)}
                  aria-pressed={sel?.id === v.id}
                >
                  <div className="var-name">
                    <strong>{v.name}</strong>
                    <span className="mono small muted">{formatLine(v.moves.split(' ')).split(' ').slice(-4).join(' ')}</span>
                    <span className="row-gap wrap">
                      {v.tags.map((t) => (
                        <Tag key={t} tone="muted">
                          {t}
                        </Tag>
                      ))}
                      {v.chapter && <Tag tone="accent">Lesson</Tag>}
                    </span>
                  </div>
                  {FACTORS.map((f) => (
                    <div key={f.key} className="var-factor">
                      <span className="factor-label">{f.label}</span>
                      <Dots
                        value={v.ratings[f.key]}
                        tone={f.goodHigh ? (v.ratings[f.key] >= 4 ? 'good' : 'neutral') : v.ratings[f.key] >= 4 ? 'warn' : 'neutral'}
                      />
                    </div>
                  ))}
                  <div className="var-factor var-stats">
                    <span className="factor-label">Master results</span>
                    <VariationResults moves={v.moves} />
                  </div>
                </div>
              ))}
            </div>
            <p className="muted small" style={{ marginTop: 12 }}>
              Tip: select a variation to preview it on the board. Use ← → to step through the moves.
            </p>
          </section>

          {lesson && (
            <section className="card">
              <h2 className="h3">Lesson chapters</h2>
              <ol className="chapter-list">
                {lesson.chapters.map((c) => {
                  const isDone = progress?.completed.includes(c.id);
                  return (
                    <li key={c.id}>
                      <a href={href(`/lesson/${opening.id}`, { chapter: c.id })} className="chapter-link">
                        <span className={`chk ${isDone ? 'done' : ''}`}>{isDone && <Icon name="check" size={13} />}</span>
                        <span className="grow">
                          <strong>{c.title}</strong>
                          <span className="muted small block">{c.intro}</span>
                        </span>
                        <Icon name="right" size={16} />
                      </a>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          <section className="card">
            <h2 className="h3">Sources &amp; further reading</h2>
            <SourceList ids={opening.sources} />
          </section>
        </div>
      </div>

      {adding && (
        <AddToRepertoireDialog
          line={adding.moves.split(' ')}
          side={opening.side}
          suggestedName={`${opening.name}`}
          onClose={() => setAdding(null)}
        />
      )}
    </div>
  );
}
