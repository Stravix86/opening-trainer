import { useMemo, useState } from 'react';
import { BoardTitle, BoardTop, MoveStrip } from '../components/BoardTop';
import { getOpening } from '../data/openings';
import { getLesson } from '../data/lessons';
import type { Variation } from '../data/types';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { AddToRepertoireDialog } from '../components/AddToRepertoire';
import { StatsExplainer } from '../components/ExplorerPanel';
import { Button, Dots, EmptyState, GamesCount, Icon, InfoTip, LinkButton, ResultBar, Section, SideBadge, Spinner, Tag } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares } from '../lib/chess';
import { MIN_RELIABLE_GAMES, useMasters } from '../lib/explorer';
import { href, movesParam } from '../lib/router';
import { useStore } from '../lib/store';
import { SourceList } from './Sources';
import { CourseCard } from './Courses';
import { COURSES } from '../data/courses';
import { IfTheyGoWrong } from '../components/IfTheyGoWrong';
import { trapsFor } from '../data/traps';

type VarFilter = 'all' | 'beginner' | 'popular' | 'todo';
type SortKey = 'default' | 'beginner' | 'theory' | 'difficulty' | 'straightforward' | 'surprise';

type FactorKey = 'theory' | 'difficulty' | 'straightforward' | 'surprise';
const FACTORS: { key: FactorKey; label: string; help: string; goodHigh: boolean }[] = [
  { key: 'theory', label: 'Theory to learn', help: 'How many concrete moves you need to memorize. More dots = more theory.', goodHigh: false },
  { key: 'difficulty', label: 'Difficulty', help: 'How hard the ideas and typical positions are to understand. More dots = harder.', goodHigh: false },
  { key: 'straightforward', label: 'Easy to play', help: 'How easy it is to find good moves once you leave your preparation. More dots = easier.', goodHigh: true },
  { key: 'surprise', label: 'Surprise value', help: 'How likely a typical opponent is to be unprepared. More dots = more surprising.', goodHigh: true },
];

/** Plain-English words for each 1–5 rating, so beginners don't have to decode dots. */
const WORDS: Record<FactorKey, string[]> = {
  theory: ['Very little', 'Little', 'Some', 'A lot', 'Heavy'],
  difficulty: ['Very easy', 'Easy', 'Medium', 'Tricky', 'Very complex'],
  straightforward: ['Hard', 'Needs care', 'Fairly natural', 'Easy', 'Very easy'],
  surprise: ['Well known', 'Common', 'Some', 'Surprising', 'Very surprising'],
};
const SHORT: Record<FactorKey, string> = {
  theory: 'Theory to memorise',
  difficulty: 'Ideas to understand',
  straightforward: 'Finding moves later',
  surprise: 'Surprise value',
};

function toneOf(goodHigh: boolean, v: number): 'good' | 'neutral' | 'warn' {
  if (goodHigh) return v >= 4 ? 'good' : v <= 2 ? 'warn' : 'neutral';
  return v <= 2 ? 'good' : v >= 4 ? 'warn' : 'neutral';
}

const beginnerFriendly = (v: Variation) => v.ratings.theory <= 2 && v.ratings.difficulty <= 3 && v.ratings.straightforward >= 3;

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
  const t = d.white + d.draws + d.black || 1;
  const p = (n: number) => `${Math.round((n / t) * 100)}%`;
  return (
    <div className={`var-results ${d.total < MIN_RELIABLE_GAMES ? 'small-sample' : ''}`}>
      <ResultBar white={d.white} draws={d.draws} black={d.black} compact />
      <span className="muted small">
        White won {p(d.white)} · drew {p(d.draws)} · Black won {p(d.black)} · <GamesCount n={d.total} /> master games
        {d.total < MIN_RELIABLE_GAMES ? ' (small sample)' : ''}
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
  const [filter, setFilter] = useState<VarFilter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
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
  if (sort === 'beginner') {
    const score = (v: Variation) => v.ratings.theory + v.ratings.difficulty - v.ratings.straightforward;
    sorted.sort((a, b) => score(a) - score(b));
  } else if (sort !== 'default') {
    const f = FACTORS.find((x) => x.key === sort)!;
    sorted.sort((a, b) => (f.goodHigh ? b.ratings[sort] - a.ratings[sort] : a.ratings[sort] - b.ratings[sort]));
  }

  const learned = (v: Variation) => !!v.chapter && !!progress?.completed.includes(v.chapter);
  const popular = (v: Variation) => v.ratings.popularity >= 4 || v.tags.includes('Popular online');
  const FILTERS: { key: VarFilter; label: string; test: (v: Variation) => boolean }[] = [
    { key: 'all', label: 'All', test: () => true },
    { key: 'beginner', label: 'Good for beginners', test: beginnerFriendly },
    { key: 'popular', label: 'Common online', test: popular },
    { key: 'todo', label: 'Not learned yet', test: (v) => !learned(v) },
  ];
  const filterTest = FILTERS.find((f) => f.key === filter)!.test;
  const visible = sorted.filter(filterTest);
  const learnedCount = opening.variations.filter(learned).length;

  const done = progress?.completed.length ?? 0;
  const total = lesson?.chapters.length ?? 0;
  const firstUndone = lesson?.chapters.find((c) => !progress?.completed.includes(c.id));
  const resumeChapter = progress?.lastChapter ?? firstUndone?.id;

  // Tapping a row shows it on the board and opens it in place (tap again to close), so its buttons stay in reach.
  const selectVariation = (v: Variation) => {
    setSelId(v.id);
    setPly(null);
    setOpenId((o) => (o === v.id ? null : v.id));
  };
  const showOnBoard = () => document.querySelector('.opening-board')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const shownSans = sans.slice(0, shown);
  const courses = COURSES.filter((c) => c.openings.includes(opening.id)).sort((a, b) => Number(b.side === opening.side) - Number(a.side === opening.side));
  const baseLen = opening.moves.split(' ').length;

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
              <span>
                {done === 0 ? 'Start' : done === total ? 'Review' : 'Continue'}
                <span className="hide-phone-inline"> the</span> lesson
              </span>
            </LinkButton>
          )}
          <LinkButton size="lg" icon="play" href={href('/play', { o: opening.id })}>
            <span>
              Play<span className="hide-phone-inline"> it against a</span>
              <span className="phone-only"> vs</span> bot
            </span>
          </LinkButton>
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
          <BoardTop>
            {sel && <BoardTitle extra={<span className="bt-kicker">ECO {sel.eco}</span>}>{sel.name}</BoardTitle>}
            <MoveStrip sans={sans} ply={shown} onSelect={setPly} />
          </BoardTop>
          <Board fen={fenAfter(shownSans)} orientation={opening.side} lastMove={lastMoveSquares(shownSans)} />
          <div className="board-controls">
            <button className="icon-btn step-btn" onClick={() => setPly(Math.max(0, shown - 1))} aria-label="Previous move">
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={() => setPly(Math.min(sans.length, shown + 1))} aria-label="Next move">
              <Icon name="right" />
            </button>
            <span className="grow" />
            <button className="icon-btn jump-btn jump-first" onClick={() => setPly(0)} aria-label="First move">
              <Icon name="first" />
            </button>
            <button className="icon-btn jump-btn jump-last" onClick={() => setPly(sans.length)} aria-label="Last move">
              <Icon name="last" />
            </button>
          </div>
          {sel && (
            <div className="card preview-card">
              <div className="preview-title hide-phone">
                <strong>{sel.name}</strong>
                <span className="muted small">ECO {sel.eco}</span>
              </div>
              <MoveList className="hide-phone" sans={sans} ply={shown} onSelect={setPly} />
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
                <LinkButton size="sm" variant="ghost" icon="play" href={href('/play', { o: opening.id, line: sel.id })}>
                  Play vs bot
                </LinkButton>
              </div>
            </div>
          )}
        </div>

        <div className="opening-main">
          <Section id="op-ideas" title="Key ideas" icon="bulb" summary={`${opening.ideas.length} ideas`} defaultOpen>
            <ul className="ideas">
              {opening.ideas.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </Section>

          <Section
            id="op-vars"
            title="Variations"
            icon="layers"
            summary={`${opening.variations.length} lines${learnedCount ? ` · ${learnedCount} learned` : ''}`}
            defaultOpen
          >
            <p className="muted small vc-intro">
              Each variation is a different way the game can go. Tap one to see it on the board and to learn it.{' '}
              <InfoTip>
                <StatsExplainer />
              </InfoTip>
            </p>
            <div className="var-tools">
              {opening.variations.length > 4 && (
                <div className="chips chips-scroll" role="group" aria-label="Show">
                  {FILTERS.map((f) => {
                    const n = opening.variations.filter(f.test).length;
                    if (f.key !== 'all' && n === 0) return null;
                    return (
                      <button key={f.key} className={`chip ${filter === f.key ? 'active' : ''}`} onClick={() => setFilter(f.key)} aria-pressed={filter === f.key}>
                        {f.label} <span className="chip-n">{n}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <label className="sort">
                <span className="muted small">Sort</span>
                <select className="select sm" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                  <option value="default">Main lines first</option>
                  <option value="beginner">Best for beginners</option>
                  <option value="theory">Least theory</option>
                  <option value="difficulty">Easiest to learn</option>
                  <option value="straightforward">Easiest to play</option>
                  <option value="surprise">Most surprising</option>
                </select>
              </label>
            </div>

            <div className="vlist">
              {visible.length === 0 && <p className="muted small">Nothing here – you’ve learned them all.</p>}
              {visible.map((v) => {
                const vs = v.moves.split(' ');
                const base = Math.min(baseLen, vs.length - 1);
                const open = openId === v.id;
                const isLearned = learned(v);
                return (
                  <div key={v.id} className={`vcard ${sel?.id === v.id ? 'selected' : ''} ${open ? 'open' : ''}`}>
                    <button className="vc-main" onClick={() => selectVariation(v)} aria-expanded={open}>
                      <span className="vc-head">
                        <span className={`chk ${isLearned ? 'done' : ''}`} aria-label={isLearned ? 'Learned' : 'Not learned yet'}>
                          {isLearned && <Icon name="check" size={12} />}
                        </span>
                        <strong className="vc-name">{v.name}</strong>
                        <Icon name="down" size={16} className="vc-chev" />
                      </span>
                      <span className="vc-moves mono small">
                        <span className="vc-base">{formatLine(vs.slice(0, base))}</span> {formatLine(vs.slice(base), base)}
                      </span>
                      {(beginnerFriendly(v) || popular(v)) && (
                        <span className="vc-badges">
                          {beginnerFriendly(v) && <Tag tone="accent">Good for beginners</Tag>}
                          {popular(v) && <Tag tone="muted">Common online</Tag>}
                        </span>
                      )}
                    </button>
                    {open && (
                      <div className="vc-detail">
                        <p className="small vc-full">{v.summary}</p>
                        <div className="btn-row">
                          {v.chapter && (
                            <LinkButton variant="primary" size="sm" icon="play" href={href(`/lesson/${opening.id}`, { chapter: v.chapter })}>
                              {isLearned ? 'Review this line' : 'Learn this line'}
                            </LinkButton>
                          )}
                          <LinkButton size="sm" icon="play" href={href('/play', { o: opening.id, line: v.id })}>
                            Play vs bot
                          </LinkButton>
                          <Button size="sm" icon="plus" onClick={() => setAdding(v)}>
                            Add to repertoire
                          </Button>
                          <Button size="sm" variant="ghost" icon="eye" className="narrow-only" onClick={showOnBoard}>
                            See the board
                          </Button>
                        </div>
                        <div className="vc-factors">
                          {FACTORS.map((f) => {
                            const val = v.ratings[f.key];
                            const tone = toneOf(f.goodHigh, val);
                            return (
                              <div key={f.key} className={`vc-factor tone-${tone}`} title={f.help}>
                                <span className="vc-flabel">{SHORT[f.key]}</span>
                                <span className="vc-fval">
                                  <Dots value={val} tone={tone} />
                                  {WORDS[f.key][val - 1]}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <VariationResults moves={v.moves} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Section>

          {lesson && (
            <Section id="op-chapters" className="op-chapters" title="Lesson chapters" icon="play" summary={`${done}/${total} done`} defaultOpen={total <= 6}>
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
            </Section>
          )}

          {trapsFor(opening.id).length > 0 && (
            <Section id="op-traps" title="If they go wrong" icon="target" summary={`${trapsFor(opening.id).length} traps and mistakes to know`} defaultOpen>
              <IfTheyGoWrong openingId={opening.id} side={opening.side} />
            </Section>
          )}

          {courses.length > 0 && (
            <Section
              id="op-courses"
              title="Free courses by strong players"
              icon="file"
              summary={`${courses.length} course${courses.length > 1 ? 's' : ''}`}
              actions={
                <a href="#/courses" className="link small nowrap">
                  All courses
                </a>
              }
            >
              <p className="muted small">Studies by titled players on Lichess. Add one to your repertoire in a click.</p>
              <div className="course-list-compact">
                {courses.map((c) => (
                  <CourseCard key={c.id} c={c} compact />
                ))}
              </div>
            </Section>
          )}

          <Section id="op-sources" title="Sources & further reading" icon="book" summary={`${opening.sources.length} sources`}>
            <SourceList ids={opening.sources} />
          </Section>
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
