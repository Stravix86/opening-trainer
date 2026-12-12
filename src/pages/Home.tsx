import { useEffect, useState } from 'react';
import { useLichessAuth } from '../lib/lichessAuth';
import { LichessAccount } from './Settings';
import { OPENINGS, getOpening } from '../data/openings';
import { getLesson } from '../data/lessons';
import { TOPICS } from '../data/endgames';
import { Board } from '../components/Board';
import { Icon, LinkButton, Section, SideBadge, Tag } from '../components/ui';
import { fenAfter } from '../lib/chess';
import { readyCount, useStore } from '../lib/store';
import { useActivities } from '../lib/resume';
import { href } from '../lib/router';
import { RecentGames } from '../components/RecentGames';

const STEPS = [
  { icon: 'book', title: 'Pick an opening', text: 'Browse the library. Each opening shows how hard it is and how often it’s played.' },
  { icon: 'bulb', title: 'Learn it', text: 'A guided lesson: you play the moves, with arrows and a short reason for each.' },
  { icon: 'tree', title: 'Save it', text: 'Add the lines to your repertoire – your personal list of moves, sorted in folders.' },
  { icon: 'target', title: 'Train it', text: 'Play your moves from memory a few minutes a day. Mistakes come back sooner.' },
];

const TILES = [
  { to: '#/library', icon: 'book', title: 'Learn an opening', text: `Guided lessons for ${OPENINGS.length} openings` },
  { to: '#/train', icon: 'target', title: 'Train', text: 'Openings, tactics, endgames – with a timer and streaks' },
  { to: '#/puzzles', icon: 'puzzle', title: 'Solve puzzles', text: 'Tactics from easy to master level' },
  { to: '#/endgames', icon: 'flag', title: 'Practise endgames', text: `${TOPICS.length} must-know endings, step by step` },
];

const MORE_LINKS = [
  { to: '#/quiz', icon: 'spark', label: 'Find my openings' },
  { to: '#/traps', icon: 'alert', label: 'Opening traps' },
  { to: '#/masters', icon: 'crown', label: 'How masters play' },
  { to: '#/courses', icon: 'file', label: 'Free courses' },
  { to: '#/analysis', icon: 'compass', label: 'Analysis board' },
  { to: '#/discover', icon: 'star', label: 'Openings by style' },
  { to: '#/games', icon: 'chart', label: 'Check my games' },
  { to: '#/scout', icon: 'eye', label: 'Scout an opponent' },
];

export function HomePage() {
  const s = useStore((x) => x);

  const lastLesson = Object.entries(s.lessons)
    .filter(([, v]) => v.lastChapter)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)[0];
  const lastOpening = lastLesson && getOpening(lastLesson[0]);
  // Resume where it makes sense: the last chapter if it isn't finished, else the next unfinished one.
  const lastChapter = (() => {
    if (!lastOpening) return undefined;
    const chapters = getLesson(lastOpening.id)?.chapters ?? [];
    const done = lastLesson![1].completed ?? [];
    const i = chapters.findIndex((c) => c.id === lastLesson![1].lastChapter);
    const order = i < 0 ? chapters : [...chapters.slice(i), ...chapters.slice(0, i)];
    return order.find((c) => !done.includes(c.id));
  })();
  const startedLesson = !!lastLesson;

  const due = readyCount(s.repertoires, s.training);
  const acts = useActivities();
  const egStarted = Object.keys(s.endgames ?? {}).length > 0;
  const isNew = !startedLesson && !egStarted && s.repertoires.every((r) => r.example);
  const featured = ['italian', 'caro-kann', 'london'].map((id) => getOpening(id)!);

  return (
    <div className="page home">
      <section className="home-hero">
        <div className="home-hero-text">
          <h1>{isNew ? 'Learn chess openings you’ll actually remember.' : 'Welcome back.'}</h1>
          <p className="lead">
            {isNew
              ? 'Learn an opening with a short guided lesson, save the moves, then practise them for a few minutes a day.'
              : 'Here’s what to do next.'}
          </p>
          <NextStep due={due} lastOpening={lastOpening} lastChapter={lastChapter} isNew={isNew} />
          {acts.length > 0 && (
            <div className="continue-list home-continue">
              <span className="kicker">Continue where you left off</span>
              {acts.slice(0, 2).map((a) => (
                <a key={a.kind} className="card continue-row" href={a.href}>
                  <Icon name="play" size={16} />
                  <span className="grow">
                    <strong className="clamp-1">{a.title}</strong>
                    {a.detail && <span className="muted small clamp-1">{a.detail}</span>}
                  </span>
                  <Icon name="right" size={16} />
                </a>
              ))}
            </div>
          )}
        </div>
        <div className="home-hero-board" aria-hidden>
          <Board
            preview
            fen={fenAfter('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5'.split(' '))}
            orientation="w"
            shapes={[{ orig: 'f5', dest: 'e4', brush: 'red' }, { orig: 'c6', dest: 'd5', brush: 'green' }]}
            lastMove={['c8', 'f5']}
          />
        </div>
      </section>

      <LichessWelcome />

      <RecentGames />

      <section>
        <h2 className="home-h2">What would you like to do?</h2>
        <div className="home-tiles">
          {TILES.map((t) => (
            <a key={t.to} className="home-tile" href={t.to}>
              <span className="ht-icon">
                <Icon name={t.icon} size={22} />
              </span>
              <span className="ht-text">
                <strong>{t.title}</strong>
                <span className="muted small">{t.text}</span>
              </span>
              {t.to === '#/train' && due > 0 && <span className="rb-due">{due} due</span>}
              <Icon name="right" size={16} className="ht-arrow" />
            </a>
          ))}
        </div>
        <div className="home-more">
          <span className="muted small nowrap">Also here:</span>
          {MORE_LINKS.map((l) => (
            <a key={l.to} href={l.to} className="chip">
              <Icon name={l.icon} size={14} /> {l.label}
            </a>
          ))}
        </div>
      </section>

      <div className="home-folds">
        <Section id="home-how" title="How this site works" icon="info" summary="4 simple steps" defaultOpen={isNew}>
          <ol className="how-steps">
            {STEPS.map((st, i) => (
              <li key={st.title}>
                <span className="how-num">{i + 1}</span>
                <span>
                  <strong>{st.title}</strong>
                  <span className="muted block small">{st.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </Section>

        <Section
          id="home-start"
          title="Good first openings"
          icon="star"
          summary="Easy to learn, played everywhere"
          defaultOpen={isNew}
          actions={
            <a href="#/library" className="link small nowrap">
              See all
            </a>
          }
        >
          <div className="grid cols-3">
            {featured.map((o) => (
              <a key={o.id} className="card card-link opening-mini" href={`#/opening/${o.id}`}>
                <div className="row-gap">
                  <SideBadge side={o.side} />
                  <Tag tone="muted">{o.level}</Tag>
                </div>
                <div className="card-title">{o.name}</div>
                <p className="muted clamp-2">{o.summary}</p>
              </a>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}

/** One clear thing to do next: train due lines, finish a lesson, or start the first one. */
function NextStep({
  due,
  lastOpening,
  lastChapter,
  isNew,
}: {
  due: number;
  lastOpening?: ReturnType<typeof getOpening>;
  lastChapter?: { id: string; title: string };
  isNew: boolean;
}) {
  const batch = Math.min(due, 10);
  const minutes = Math.max(1, Math.round(batch * 0.5));
  const resume = lastOpening && lastChapter ? href(`/lesson/${lastOpening.id}`, { chapter: lastChapter.id }) : null;

  if (isNew)
    return (
      <div className="next-step">
        <LinkButton href="#/opening/italian" variant="primary" size="lg" icon="play">
          Start your first lesson
        </LinkButton>
        <a href="#/library" className="link">
          or browse all openings
        </a>
      </div>
    );

  if (due > 0)
    return (
      <div className="next-step card">
        <div className="ns-text">
          <span className="kicker">Today</span>
          <strong>
            {due} line{due > 1 ? 's' : ''} to practise
          </strong>
          <span className="muted small">
            About {minutes} minute{minutes > 1 ? 's' : ''}{batch === due ? '' : ` for the first ${batch}`}.
          </span>
        </div>
        <LinkButton href="#/train/lines" variant="primary" size="lg" icon="play">
          Start training
        </LinkButton>
        {resume && (
          <a href={resume} className="ns-alt small">
            Or continue your lesson: {lastOpening!.name} – {lastChapter!.title}
          </a>
        )}
      </div>
    );

  if (resume)
    return (
      <div className="next-step card">
        <div className="ns-text">
          <span className="kicker">Continue your lesson</span>
          <strong>{lastOpening!.name}</strong>
          <span className="muted small">{lastChapter!.title}</span>
        </div>
        <LinkButton href={resume} variant="primary" size="lg" icon="play">
          Continue
        </LinkButton>
      </div>
    );

  return (
    <div className="next-step card">
      <div className="ns-text">
        <span className="kicker">All caught up</span>
        <strong>Nothing to review today</strong>
        <span className="muted small">Learn something new, or practise an endgame.</span>
      </div>
      <LinkButton href="#/library" variant="primary" size="lg" icon="book">
        Learn a new opening
      </LinkButton>
    </div>
  );
}

/** First visit: offer the Lichess sign-in up front, so the online games database just works later. */
function LichessWelcome() {
  const auth = useLichessAuth();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(WELCOME_KEY) === '1';
    } catch {
      return false;
    }
  });
  // Just signed in from here: say so once, then it goes away next time.
  const [justConnected, setJustConnected] = useState(false);
  useEffect(() => {
    if (auth.auth && !hidden) {
      setJustConnected(true);
      try {
        localStorage.setItem(WELCOME_KEY, '1');
      } catch {
        /* ignore */
      }
    }
  }, [auth.auth, hidden]);
  if (hidden && !justConnected) return null;
  if (auth.auth && !justConnected) return null;
  return (
    <section className="home-welcome">
      <LichessAccount
        compact
        onSkip={
          auth.auth
            ? undefined
            : () => {
                setHidden(true);
                try {
                  localStorage.setItem(WELCOME_KEY, '1');
                } catch {
                  /* ignore */
                }
              }
        }
      />
    </section>
  );
}
const WELCOME_KEY = 'ot.welcome.lichess';
