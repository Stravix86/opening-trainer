import { playSound } from '../lib/sound';
import { replyFactor } from '../lib/settings';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Board } from '../components/Board';
import { BlindTacticsPage } from './BlindTactics';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { Button, EmptyState, Icon, LinkButton, Section, Spinner } from '../components/ui';
import { formatLine, sideName, turnOf, type Side } from '../lib/chess';
import { useFocusMode } from '../lib/focus';
import { SessionBar } from '../components/SessionBar';
import { noteActivity, readResume, writeResume } from '../lib/resume';
import { href, navigate, useRoute } from '../lib/router';
import { getState, useStore, type WoodpeckerSet } from '../lib/store';
import {
  applyUci,
  createWoodpecker,
  deleteWoodpecker,
  DIFFICULTY,
  dueReviews,
  formatMs,
  isMate,
  pickPuzzle,
  puzzleLine,
  recordPuzzle,
  recordWoodpecker,
  solverMoves,
  startCycle,
  THEME_GROUPS,
  THEME_INFO,
  themeLabel,
  usePuzzles,
  type Difficulty,
  type Puzzle,
  type PuzzleResult,
} from '../lib/puzzles';

const DIFF_KEY = 'ot.pz.difficulty';
const readDiff = (): Difficulty => {
  const v = localStorage.getItem(DIFF_KEY) as Difficulty | null;
  return v && v in DIFFICULTY ? v : 'normal';
};
const RATED_KEY = 'ot.pz.rated';
const LEVEL_KEY = 'ot.pz.level';
const readRated = () => localStorage.getItem(RATED_KEY) !== '0';
const readLevel = () => Number(localStorage.getItem(LEVEL_KEY)) || 0;
/** Casual puzzle levels; 0 = around my rating. */
const LEVELS = [0, 1000, 1400, 1800, 2200, 2600];

/** Rated/casual, difficulty and casual level – shared by the puzzle home and the solver. */
function usePzPrefs() {
  const [rated, setR] = useState(readRated);
  const [diff, setD] = useState<Difficulty>(readDiff);
  const [level, setL] = useState(readLevel);
  return {
    rated,
    diff,
    level,
    setRated: (v: boolean) => {
      setR(v);
      localStorage.setItem(RATED_KEY, v ? '1' : '0');
    },
    setDiff: (d: Difficulty) => {
      setD(d);
      localStorage.setItem(DIFF_KEY, d);
    },
    setLevel: (n: number) => {
      setL(n);
      localStorage.setItem(LEVEL_KEY, String(n));
    },
  };
}

/** The rating puzzles are picked around, from the saved preferences. */
function targetRating(rating: number): number {
  if (!readRated() && readLevel()) return readLevel();
  return rating + DIFFICULTY[readDiff()].offset;
}

function PzControls({ prefs, rating, compact }: { prefs: ReturnType<typeof usePzPrefs>; rating: number; compact?: boolean }) {
  const { rated, diff, level } = prefs;
  return (
    <div className={`pz-controls ${compact ? 'compact' : ''}`}>
      <div className="pz-ctl-row">
        {compact && <span className="small muted">Mode</span>}
        <div className={`seg ${compact ? 'seg-sm' : ''} pz-rated-seg`} role="radiogroup" aria-label="Rated or casual">
          <button role="radio" aria-checked={rated} className={rated ? 'active' : ''} onClick={() => prefs.setRated(true)}>
            <Icon name="chart" size={14} /> Rated
          </button>
          <button role="radio" aria-checked={!rated} className={!rated ? 'active' : ''} onClick={() => prefs.setRated(false)}>
            <Icon name="coffee" size={14} /> Casual
          </button>
        </div>
      </div>
      <div className="pz-ctl-row">
        {compact && <span className="small muted">{rated ? 'Difficulty' : 'Level'}</span>}
        {rated ? (
          <div className={`seg ${compact ? 'seg-sm' : ''}`} role="radiogroup" aria-label="Difficulty">
            {(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => (
              <button key={d} role="radio" aria-checked={diff === d} className={diff === d ? 'active' : ''} onClick={() => prefs.setDiff(d)} title={DIFFICULTY[d].text}>
                {DIFFICULTY[d].label}
              </button>
            ))}
          </div>
        ) : (
          <div className={`seg ${compact ? 'seg-sm' : ''}`} role="radiogroup" aria-label="Puzzle level">
            {LEVELS.map((n) => (
              <button key={n} role="radio" aria-checked={level === n} className={level === n ? 'active' : ''} onClick={() => prefs.setLevel(n)}>
                {n === 0 ? 'Mine' : n}
              </button>
            ))}
          </div>
        )}
      </div>
      {!compact && (
        <span className="muted small">
          {rated ? (
            <>
              Your rating moves with every puzzle, so they get harder as you improve. {DIFFICULTY[diff].text} Puzzles around{' '}
              <strong>{rating + DIFFICULTY[diff].offset}</strong>.
            </>
          ) : (
            <>
              No rating changes – practise freely. Puzzles around <strong>{level || rating}</strong>.
            </>
          )}
        </span>
      )}
    </div>
  );
}

export function PuzzlesPage({ sub, id }: { sub?: string; id?: string }) {
  if (sub === 'play') return <PlayPage />;
  if (sub === 'themes') return <ThemesPage />;
  if (sub === 'blind') return <BlindTacticsPage />;
  if (sub === 'woodpecker' && id) return <WoodpeckerRun setId={id} />;
  if (sub === 'woodpecker') return <WoodpeckerHome />;
  return <PuzzleHome />;
}

/* =====================================================================
   Home
   ===================================================================== */

const METHODS: { id: string; icon: string; title: string; summary: string; body: ReactNode; to?: string; cta?: string }[] = [
  {
    id: 'woodpecker',
    icon: 'retry',
    title: 'The Woodpecker method',
    summary: 'Same puzzles, again and again, faster each time',
    to: '#/puzzles/woodpecker',
    cta: 'Start a Woodpecker set',
    body: (
      <>
        <p>
          Made popular by GMs Axel Smith and Hans Tikkanen. You don’t chase new puzzles – you burn a fixed set of patterns into memory so you
          spot them instantly in your own games.
        </p>
        <ol>
          <li>Pick a set of puzzles a little below your level (100–200 is classic; start with 25–50).</li>
          <li>
            <strong>Cycle 1:</strong> solve them all carefully. Accuracy first.
          </li>
          <li>Rest a day, then solve the same set again. Aim to finish in about half the time.</li>
          <li>Keep going – around 7 cycles – until the whole set takes you a single sitting.</li>
        </ol>
      </>
    ),
  },
  {
    id: 'slow',
    icon: 'target',
    title: 'Solve like a master',
    summary: 'Slow, complete calculation – no guessing',
    to: href('/puzzles/play', { mode: 'calc' }),
    cta: 'Try hard calculation',
    body: (
      <>
        <p>The way strong players train on sites like Chess Tempo: the clock doesn’t matter, being right does.</p>
        <ol>
          <li>
            Look at every <strong>check, capture and threat</strong> – for both sides.
          </li>
          <li>Pick 2–3 candidate moves and calculate each one to the end.</li>
          <li>Before you move, ask: “What is my opponent’s best reply?”</li>
          <li>Only move when you can see the whole line. If unsure, keep calculating.</li>
        </ol>
      </>
    ),
  },
  {
    id: 'edge',
    icon: 'chart',
    title: 'Train at the edge',
    summary: 'Mostly harder puzzles, some easy ones for speed',
    body: (
      <>
        <p>
          Puzzles 150–300 points above your rating are where you grow: hard enough to make you calculate, not so hard that you guess. Use the{' '}
          <strong>Harder</strong> setting for most sessions, and <strong>Easier</strong> now and then to sharpen speed and pattern
          recognition.
        </p>
      </>
    ),
  },
  {
    id: 'review',
    icon: 'alert',
    title: 'Learn from your misses',
    summary: 'Missed puzzles come back until you know them',
    to: href('/puzzles/play', { mode: 'review' }),
    cta: 'Review my misses',
    body: (
      <p>
        Every puzzle you miss goes into your review pile and comes back after 1, 3, 7, 16 and 35 days. A miss you fix is a pattern you
        won’t miss in a game.
      </p>
    ),
  },
];

function PuzzleHome() {
  const pz = useStore((s) => s.puzzles);
  const { list } = usePuzzles();
  const prefs = usePzPrefs();
  const due = dueReviews(pz).length;
  const today = pz.day.key === new Date().toDateString() ? pz.day : { solved: 0, tried: 0 };
  const deep = list ? list.filter((p) => solverMoves(p) >= 4).length : 0;
  const activeSet = pz.sets.find((w) => w.cycles.length && !w.cycles[w.cycles.length - 1].finishedAt);

  return (
    <div className="page pz-home">
      <div className="page-head compact">
        <div>
          <h1>Puzzles</h1>
          <p className="lead">Tactics win games. Press Start – the puzzles adjust to your level as you go. Solve them right, not fast.</p>
        </div>
      </div>

      <section className="card pz-hero">
        <div className="pz-rating">
          <span className="kicker">Your puzzle rating</span>
          <span className="pz-rating-n">{pz.rating}</span>
          <Sparkline values={pz.ratingLog} />
          <span className="muted small">
            {pz.games < 20 ? `Settling in – ${pz.games}/20 puzzles` : `${pz.games} rated puzzles`}
            {today.tried > 0 && ` · today ${today.solved}/${today.tried}`}
            {pz.best > 1 && ` · best streak ${pz.best}`}
          </span>
        </div>
        <div className="pz-go">
          <LinkButton href={href('/puzzles/play', { mode: 'rated' })} variant="primary" size="lg" icon="play">
            {prefs.rated ? 'Start puzzles' : 'Start casual puzzles'}
          </LinkButton>
          <details className="pz-opts">
            <summary>
              <Icon name="sliders" size={14} /> {prefs.rated ? 'Rated' : 'Casual'} · difficulty and options
            </summary>
            <PzControls prefs={prefs} rating={pz.rating} />
          </details>
        </div>
      </section>

      {activeSet && (
        <a className="card pz-continue" href={`#/puzzles/woodpecker/${activeSet.id}`}>
          <Icon name="retry" size={20} />
          <span className="grow">
            <strong>Continue your Woodpecker set</strong>
            <span className="muted small block">
              Cycle {activeSet.cycles.length} · {activeSet.cycles[activeSet.cycles.length - 1].pos}/{activeSet.ids.length} done
            </span>
          </span>
          <Icon name="right" size={16} />
        </a>
      )}

      {due > 0 && (
        <a className="card pz-continue pz-misses" href={href('/puzzles/play', { mode: 'review' })}>
          <Icon name="alert" size={20} />
          <span className="grow">
            <strong>Fix {due} puzzle{due > 1 ? 's' : ''} you missed</strong>
            <span className="muted small block">They come back on a schedule until you solve them cleanly.</span>
          </span>
          <Icon name="right" size={16} />
        </a>
      )}

      <div>
        <h2 className="home-h2">Other ways to practise</h2>
        <p className="muted small pz-guide">
          New to puzzles? Stick with the button above, or learn one pattern at a time by theme. The rest are for when puzzles start to feel
          easy.
        </p>
        <div className="pz-ways">
          {[
            {
              href: '#/puzzles/themes',
              icon: 'layers',
              title: 'By theme',
              text: 'One pattern at a time: forks, pins, mates in two…',
              level: 'Any level',
            },
            {
              href: href('/puzzles/play', { mode: 'review' }),
              icon: 'retry',
              title: 'Review my misses',
              text: Object.keys(pz.review).length ? `${Object.keys(pz.review).length} in your pile` : 'Puzzles you miss come back here',
              level: 'Any level',
            },
            {
              href: '#/puzzles/woodpecker',
              icon: 'retry',
              title: 'Woodpecker method',
              text: 'Solve the same set again and again until it’s automatic',
              level: 'Intermediate',
            },
            {
              href: '#/puzzles/blind',
              icon: 'eye',
              title: 'Blind tactics',
              text: 'Read the moves, picture the board, then find the tactic',
              level: 'Advanced',
            },
            {
              href: href('/puzzles/play', { mode: 'calc' }),
              icon: 'target',
              title: 'Hard calculation',
              text: `${deep ? `${deep} long puzzles, ` : ''}4+ moves deep, rated 1900 and up`,
              level: 'Advanced',
            },
          ].map((t) => (
            <a key={t.title} className="pz-way" href={t.href}>
              <span className="ht-icon">
                <Icon name={t.icon} size={20} />
              </span>
              <span className="pz-way-text">
                <strong>{t.title}</strong>
                <span className="muted small">{t.text}</span>
              </span>
              <span className={`pz-level lvl-${t.level.split(' ')[0].toLowerCase()}`}>{t.level}</span>
            </a>
          ))}
        </div>
      </div>

      <div>
        <h2 className="home-h2">How to get better with puzzles</h2>
        <div className="home-folds">
          {METHODS.map((m) => (
            <Section key={m.id} id={`pz-m-${m.id}`} title={m.title} icon={m.icon} summary={m.summary}>
              <div className="pz-method">
                {m.body}
                {m.to && (
                  <LinkButton href={m.to} size="sm" iconRight="right">
                    {m.cta}
                  </LinkButton>
                )}
              </div>
            </Section>
          ))}
        </div>
      </div>

      <p className="muted xsmall">
        Puzzles: the{' '}
        <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer">
          Lichess puzzle database
        </a>{' '}
        (public domain) – {list ? `${list.length.toLocaleString()} hand-picked puzzles` : 'a curated selection'} rated 800 to almost 3000, chosen for
        popularity and a reliable rating. Your progress is saved in this browser and included in your backup.
      </p>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const w = 140;
  const h = 32;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / Math.max(1, max - min)) * (h - 4) - 2}`).join(' ');
  const up = values[values.length - 1] >= values[0];
  return (
    <svg className={`pz-spark ${up ? 'up' : 'down'}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <polyline points={pts} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/* =====================================================================
   Player
   ===================================================================== */

interface PlayerProps {
  puzzle: Puzzle;
  onDone: (r: PuzzleResult) => void;
  onNext: () => void;
  nextLabel?: string;
  /** Rating change to show after the puzzle (rated modes). */
  delta?: number | null;
  /** Show the puzzle's rating before solving (off by default – it gives the game away). */
  showRating?: boolean;
  header: ReactNode;
  info?: ReactNode;
  /** Shown under a missed puzzle. */
  missNote?: string;
}

function PuzzlePlayer({ puzzle, onDone, onNext, nextLabel = 'Next puzzle', delta, header, info, missNote = 'It’s in your review pile and will come back tomorrow.' }: PlayerProps) {
  useFocusMode(true);
  const line = useMemo(() => puzzleLine(puzzle), [puzzle]);
  const N = line.sans.length;
  const solver: Side = turnOf(line.fens[1] ?? puzzle.fen);
  const [ply, setPly] = useState(0);
  const [view, setView] = useState<number | null>(null); // browsing after the end
  const [failed, setFailed] = useState(false);
  const [hint, setHint] = useState(0);
  const [helped, setHelped] = useState(false); // any hint used in this puzzle
  const [revealed, setRevealed] = useState(false);
  const [done, setDone] = useState<null | { ok: boolean; ms: number }>(null);
  const [alt, setAlt] = useState<null | { fen: string; sq: [string, string] }>(null);
  const [msg, setMsg] = useState<null | { tone: 'good' | 'bad'; text: string }>(null);
  const [flash, setFlash] = useState<Record<string, string>>({});
  const [orientation, setOrientation] = useState<Side>(solver);
  const started = useRef(0);
  const reported = useRef(false);

  // The opponent's first move.
  useEffect(() => {
    const t = setTimeout(() => {
      setPly(1);
      started.current = Date.now();
    }, 650);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!Object.keys(flash).length) return;
    const t = setTimeout(() => setFlash({}), 700);
    return () => clearTimeout(t);
  }, [flash]);

  const finish = (ok: boolean) => {
    if (reported.current) return;
    reported.current = true;
    const r = { ok, ms: Date.now() - (started.current || Date.now()) };
    // Solved cleanly: fanfare. Finished after a slip: the move chime is enough.
    if (ok) playSound('solved');
    setDone(r);
    onDone(r);
  };

  // Show the solution, one move at a time.
  useEffect(() => {
    if (!revealed || done) return;
    if (ply >= N) {
      playSound('failed');
      finish(false);
      return;
    }
    const t = setTimeout(() => setPly((p) => p + 1), 750 * replyFactor());
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed, ply, done]);

  const yourTurn = !done && !revealed && ply >= 1 && ply < N && ply % 2 === 1;

  const onMove = (from: string, to: string) => {
    if (!yourTurn) return false;
    const want = puzzle.moves[ply];
    if (from + to === want.slice(0, 4)) {
      const next = ply + 1;
      setPly(next);
      setFlash({ [to]: 'hl-good' });
      playSound('correct');
      if (next >= N) {
        finish(!failed && !helped);
      } else {
        setMsg({ tone: 'good', text: 'Good move – keep going.' });
        setTimeout(() => setPly(next + 1), 450);
        if (next + 1 >= N) setTimeout(() => finish(!failed && !helped), 460);
      }
      return true;
    }
    const r = applyUci(line.fens[ply], from + to);
    if (r && isMate(r.fen)) {
      // Lichess rule: any checkmate counts.
      setAlt({ fen: r.fen, sq: [from, to] });
      setPly(N);
      finish(!failed && !helped);
      return true;
    }
    if (!r) return false;
    setFailed(true);
    setFlash({ [to]: 'hl-bad' });
    playSound('wrong');
    setMsg({ tone: 'bad', text: `${r.san} isn’t it. Look again – checks, captures, threats – or show the solution.` });
    return false;
  };

  // after a correct move the hint is spent
  useEffect(() => setHint(0), [ply]);

  const shown = view ?? ply;
  const fen = alt && shown >= N ? alt.fen : line.fens[Math.min(shown, line.fens.length - 1)];
  const lastMove = alt && shown >= N ? alt.sq : shown > 0 ? line.squares[shown - 1] : undefined;
  const want = yourTurn ? puzzle.moves[ply] : '';
  const k = (sq: string) => sq as Key;
  const shapes: DrawShape[] =
    yourTurn && hint > 0
      ? hint === 1
        ? [{ orig: k(want.slice(0, 2)), brush: 'green' }]
        : [{ orig: k(want.slice(0, 2)), dest: k(want.slice(2, 4)), brush: 'green' }]
      : revealed && !done && ply < N && ply % 2 === 1
        ? [{ orig: k(puzzle.moves[ply].slice(0, 2)), dest: k(puzzle.moves[ply].slice(2, 4)), brush: 'blue' }]
        : [];

  const go = (p: number) => done && setView(Math.max(0, Math.min(N, p)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT')) return;
      if (e.key === 'Enter' && done) {
        e.preventDefault();
        onNext();
      } else if (done && e.key === 'ArrowLeft') go(shown - 1);
      else if (done && e.key === 'ArrowRight') go(shown + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="page pz-play">
      {header}
      <div className="board-layout">
        <div className="board-col">
          <Board
            fen={fen}
            orientation={orientation}
            movable={yourTurn ? solver : null}
            onMove={onMove}
            lastMove={lastMove as [string, string] | undefined}
            shapes={shapes}
            highlights={flash}
            evalBar={false}
          />
          <div className="board-controls">
            <button className="icon-btn step-btn" onClick={() => go(shown - 1)} disabled={!done} aria-label="Previous move">
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={() => go(shown + 1)} disabled={!done} aria-label="Next move">
              <Icon name="right" />
            </button>
            <span className="grow" />
            {!done && <Timer start={started} running={ply >= 1 && !done} />}
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board">
              <Icon name="flip" />
            </button>
          </div>
        </div>

        <div className="side-col">
          <div className={`card pz-bubble ${done ? (done.ok ? 'ok' : 'miss') : ''}`}>
            {!done ? (
              <>
                {ply === 0 ? (
                  <p className="pz-say">
                    <span className="typing" /> {sideName(solver === 'w' ? 'b' : 'w')} is about to move…
                  </p>
                ) : (
                  <>
                    <p className="pz-say">
                      <span className={`dot side-${solver}`} />
                      {yourTurn ? (
                        <>
                          {sideName(solver === 'w' ? 'b' : 'w')} {ply === 1 ? 'played' : 'replied'} <strong className="mono">{line.sans[ply - 1]}</strong>.{' '}
                        </>
                      ) : null}
                      {revealed ? (
                        'Here’s the solution…'
                      ) : yourTurn ? (
                        <strong>Find the best move for {sideName(solver)}.</strong>
                      ) : (
                        <span className="muted">
                          <span className="typing" /> Opponent replies…
                        </span>
                      )}
                    </p>
                    {msg && !revealed && <p className={`pz-msg ${msg.tone}`}>{msg.text}</p>}
                    {!revealed && (
                      <div className="btn-row">
                        <Button size="sm" icon="bulb" onClick={() => {
                            setHint((h) => Math.min(2, h + 1));
                            setHelped(true);
                          }} disabled={!yourTurn || hint >= 2}>
                          {hint === 0 ? 'Hint' : 'Show move'}
                        </Button>
                        <Button size="sm" variant="ghost" icon="eye" onClick={() => setRevealed(true)} disabled={ply < 1}>
                          Show solution
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                <div className="pz-result">
                  <span className={`complete-icon ${done.ok ? '' : 'warn'}`}>
                    <Icon name={done.ok ? 'check' : 'retry'} size={18} />
                  </span>
                  <div className="grow">
                    <strong>{done.ok ? 'Solved!' : revealed ? 'Missed – study the solution' : failed ? 'Solved after a miss' : 'Solved with a hint'}</strong>
                    <div className="muted small">
                      Puzzle rated <strong>{puzzle.rating}</strong> · {formatMs(done.ms)}
                      {delta != null && delta !== 0 && (
                        <span className={delta > 0 ? 'ok-text' : 'bad-text'}>
                          {' '}
                          · {delta > 0 ? '+' : ''}
                          {delta}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <p className="pz-line mono small">{formatSolution(line.sans, line.fens[1] ?? puzzle.fen)}</p>
                <div className="pz-themes">
                  {puzzle.themes
                    .filter((t) => THEME_INFO[t] && !['long', 'short', 'veryLong', 'oneMove', 'master', 'crushing', 'advantage'].includes(t))
                    .slice(0, 4)
                    .map((t) => (
                      <span key={t} className="tag tag-muted">
                        {themeLabel(t)}
                      </span>
                    ))}
                </div>
                <div className="btn-row">
                  <Button variant="primary" iconRight="right" onClick={onNext}>
                    {nextLabel} <span className="kbd">Enter</span>
                  </Button>
                  <a className="btn btn-ghost btn-sm" href={`https://lichess.org/training/${puzzle.id}`} target="_blank" rel="noreferrer">
                    <Icon name="external" size={15} /> Lichess
                  </a>
                </div>
                {!done.ok && <p className="muted xsmall">{missNote}</p>}
              </>
            )}
          </div>
          {info}
        </div>
      </div>
    </div>
  );
}

/** The solution with real move numbers, from the position after the opponent's set-up move. */
function formatSolution(sans: string[], fenAfterSetup: string): string {
  const f = fenAfterSetup.split(' ');
  const offset = (Number(f[5] || 1) - 1) * 2 + (f[1] === 'b' ? 1 : 0);
  return formatLine(sans.slice(1), offset);
}

function Timer({ start, running }: { start: React.MutableRefObject<number>; running: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  const s = start.current ? Math.floor((Date.now() - start.current) / 1000) : 0;
  return (
    <span className="pz-timer mono small" aria-label="Time">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
    </span>
  );
}

/* =====================================================================
   Rated / theme / calculation / review
   ===================================================================== */

type Mode = 'rated' | 'theme' | 'calc' | 'review';
const MODE_LABEL: Record<Mode, string> = { rated: 'Puzzles', theme: 'Theme', calc: 'Hard calculation', review: 'Review my misses' };

function PlayPage() {
  const route = useRoute();
  const mode = ((route.query.get('mode') as Mode) || 'rated') as Mode;
  const theme = route.query.get('theme') ?? undefined;
  const { list, error } = usePuzzles();
  const pz = useStore((s) => s.puzzles);
  const prefs = usePzPrefs();
  const [cur, setCur] = useState<Puzzle | null>(null);
  const [delta, setDelta] = useState<number | null>(null);
  const [session, setSession] = useState({ solved: 0, tried: 0 });
  const [empty, setEmpty] = useState(false);
  const seen = useRef(new Set<string>());

  const pick = (): Puzzle | null => {
    if (!list) return null;
    const rating = getRating();
    if (mode === 'review') {
      const ids = dueReviews(getPz()).filter((id) => !seen.current.has(id));
      const p = ids.map((id) => list.find((x) => x.id === id)).find(Boolean);
      return p ?? null;
    }
    if (mode === 'calc')
      return pickPuzzle(list, { target: Math.max(1900, !readRated() && readLevel() ? readLevel() : rating + 150), minMoves: 4, avoid: seen.current });
    return pickPuzzle(list, { target: targetRating(rating), theme: mode === 'theme' ? theme : undefined, avoid: seen.current });
  };

  const resumeKey = `pz|${mode}|${theme ?? ''}`;
  const next = (first = false) => {
    // Coming back (Back button, another tab) shows the puzzle you were on, unless you already finished it.
    const savedId = first ? readResume<{ id: string; at: number }>(resumeKey, 86400000) : null;
    const savedP = savedId && list ? list.find((x) => x.id === savedId.id) : undefined;
    const unsolved = savedP && !((getPz().history[savedP.id]?.at ?? 0) > savedId!.at);
    const p = unsolved ? savedP! : pick();
    setDelta(null);
    if (!p) {
      setEmpty(true);
      setCur(null);
      return;
    }
    seen.current.add(p.id);
    setEmpty(false);
    setCur(p);
    writeResume(resumeKey, { id: p.id, at: Date.now() });
    noteActivity({
      kind: 'puzzles',
      title: mode === 'theme' && theme ? `Puzzles: ${themeLabel(theme)}` : `Puzzles: ${MODE_LABEL[mode]}`,
      href: href('/puzzles/play', { mode, theme }),
    });
  };

  useEffect(() => {
    seen.current = new Set();
    if (list) next(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, mode, theme]);

  const onDone = (r: PuzzleResult) => {
    if (!cur) return;
    const d = recordPuzzle(cur, r, { rated: mode !== 'review' && readRated() });
    setDelta(d);
    setSession((s) => ({ solved: s.solved + (r.ok ? 1 : 0), tried: s.tried + 1 }));
  };

  if (error)
    return (
      <div className="page narrow">
        <EmptyState icon="alert" title="Couldn’t load puzzles" action={<Button onClick={() => location.reload()}>Try again</Button>}>
          {error}
        </EmptyState>
      </div>
    );
  if (!list)
    return (
      <div className="page narrow pz-loading">
        <Spinner /> Loading puzzles…
      </div>
    );
  if (empty || !cur)
    return (
      <div className="page narrow">
        <EmptyState
          icon={mode === 'review' ? 'check' : 'search'}
          title={mode === 'review' ? 'Nothing to review right now' : 'No more puzzles here'}
          action={<LinkButton href="#/puzzles">Back to puzzles</LinkButton>}
        >
          {mode === 'review'
            ? Object.keys(pz.review).length
              ? 'Your missed puzzles come back on schedule – check again tomorrow.'
              : 'Puzzles you miss will show up here so you can fix them.'
            : 'Try another theme or difficulty.'}
        </EmptyState>
      </div>
    );

  const header = (
    <SessionBar
      title={mode === 'theme' && theme ? themeLabel(theme) : MODE_LABEL[mode]}
      detail={session.tried > 0 ? `${session.solved} of ${session.tried} solved this session` : 'Find the best move'}
      endHref="#/puzzles"
    >
      {mode !== 'review' &&
        (prefs.rated ? (
          <span className="pz-badge" title="Your puzzle rating">
            {pz.rating}
          </span>
        ) : (
          <span className="pz-badge casual" title="Casual – your rating doesn’t change">
            Casual
          </span>
        ))}
    </SessionBar>
  );

  const info = (
    <div className="card tight pz-info">
      {mode === 'rated' || mode === 'theme' ? (
        <PzControls prefs={prefs} rating={pz.rating} compact />
      ) : mode === 'calc' ? (
        <>
          <p className="small muted no-margin">
            <strong>{solverMoves(cur)} moves to find.</strong> Calculate the whole line before your first move: checks, captures, threats – and
            your opponent’s best reply.
          </p>
          <PzControls prefs={prefs} rating={pz.rating} compact />
        </>
      ) : (
        <p className="small muted no-margin">You missed this one before. Solve it cleanly to push it further out.</p>
      )}
    </div>
  );

  return <PuzzlePlayer key={cur.id} puzzle={cur} onDone={onDone} onNext={() => next()} delta={mode === 'review' || !prefs.rated ? null : delta} header={header} info={info} />;
}

const getPz = () => getState().puzzles;
const getRating = () => getState().puzzles.rating;

/* =====================================================================
   Themes
   ===================================================================== */

function ThemesPage() {
  const { list } = usePuzzles();
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    list?.forEach((p) => p.themes.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1)));
    return m;
  }, [list]);
  return (
    <div className="page pz-themes-page">
      <nav className="crumbs">
        <a href="#/puzzles">Puzzles</a>
        <Icon name="right" size={14} />
        <span>Themes</span>
      </nav>
      <div className="page-head compact">
        <div>
          <h1>Puzzles by theme</h1>
          <p className="lead">Drill one idea until you see it everywhere. Puzzles are picked around your rating.</p>
        </div>
      </div>
      {THEME_GROUPS.map((g) => (
        <section key={g.title} className="pz-theme-group">
          <h2 className="home-h2">{g.title}</h2>
          <div className="pz-theme-grid">
            {g.ids
              .filter((t) => (counts.get(t) ?? 0) >= 5 || !list)
              .map((t) => (
                <a key={t} className="pz-theme" href={href('/puzzles/play', { mode: 'theme', theme: t })}>
                  <strong>{themeLabel(t)}</strong>
                  <span className="muted small">{THEME_INFO[t]?.text}</span>
                  {list && <span className="pz-theme-n">{counts.get(t)}</span>}
                </a>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/* =====================================================================
   Woodpecker
   ===================================================================== */

const WP_SIZES = [25, 50, 100, 200];
const WP_BANDS: { label: string; lo: number; hi: number }[] = [
  { label: '1000–1500', lo: 1000, hi: 1500 },
  { label: '1500–1900', lo: 1500, hi: 1900 },
  { label: '1900–2300', lo: 1900, hi: 2300 },
  { label: '2300–2700', lo: 2300, hi: 2700 },
  { label: '2700+', lo: 2700, hi: 9999 },
];

function WoodpeckerHome() {
  const pz = useStore((s) => s.puzzles);
  const { list } = usePuzzles();
  const suggested = WP_BANDS.findIndex((b) => pz.rating - 150 >= b.lo && pz.rating - 150 < b.hi);
  const [size, setSize] = useState(50);
  const [band, setBand] = useState(Math.max(0, suggested));
  const [err, setErr] = useState('');
  const create = () => {
    if (!list) return;
    const b = WP_BANDS[band];
    const set = createWoodpecker(list, size, b.lo, b.hi);
    if (!set) {
      setErr('Not enough puzzles in that range for a set this big – pick a smaller set or another range.');
      return;
    }
    startCycle(set.id);
    navigate(`/puzzles/woodpecker/${set.id}`);
  };

  return (
    <div className="page pz-wp">
      <nav className="crumbs">
        <a href="#/puzzles">Puzzles</a>
        <Icon name="right" size={14} />
        <span>Woodpecker method</span>
      </nav>
      <div className="page-head compact">
        <div>
          <h1>Woodpecker method</h1>
          <p className="lead">Solve one set of puzzles, then solve the same set again and again – faster every cycle – until the patterns are automatic.</p>
        </div>
      </div>

      <ol className="how-steps wp-steps">
        <li>
          <span className="how-num">1</span>
          <span>
            <strong>Make a set</strong>
            <span className="muted block small">A little below your level. 50 is a good start.</span>
          </span>
        </li>
        <li>
          <span className="how-num">2</span>
          <span>
            <strong>Cycle 1: be accurate</strong>
            <span className="muted block small">Calculate fully. Time doesn’t matter yet.</span>
          </span>
        </li>
        <li>
          <span className="how-num">3</span>
          <span>
            <strong>Repeat, faster</strong>
            <span className="muted block small">Rest a day, then aim for about half the time.</span>
          </span>
        </li>
        <li>
          <span className="how-num">4</span>
          <span>
            <strong>~7 cycles</strong>
            <span className="muted block small">Until the whole set flows in one sitting.</span>
          </span>
        </li>
      </ol>

      {pz.sets.length > 0 && (
        <section>
          <h2 className="home-h2">Your sets</h2>
          <div className="wp-sets">
            {pz.sets.map((w) => (
              <WpSetCard key={w.id} w={w} />
            ))}
          </div>
        </section>
      )}

      <section className="card wp-new">
        <h2 className="h3">New set</h2>
        <div className="wp-form">
          <div>
            <span className="small muted block">How many puzzles</span>
            <div className="seg">
              {WP_SIZES.map((n) => (
                <button key={n} className={size === n ? 'active' : ''} onClick={() => setSize(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="small muted block">Puzzle ratings{suggested >= 0 ? ' (suggested for you is highlighted)' : ''}</span>
            <div className="seg wp-bands">
              {WP_BANDS.map((b, i) => (
                <button key={b.label} className={`${band === i ? 'active' : ''} ${i === suggested ? 'suggested' : ''}`} onClick={() => setBand(i)}>
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {err && <p className="bad-text small">{err}</p>}
        <Button variant="primary" icon="play" onClick={create} disabled={!list}>
          Create set & start cycle 1
        </Button>
      </section>
    </div>
  );
}

function WpSetCard({ w }: { w: WoodpeckerSet }) {
  const last = w.cycles[w.cycles.length - 1];
  const active = last && !last.finishedAt;
  return (
    <div className="card wp-set">
      <div className="wp-set-head">
        <div className="grow">
          <strong>{w.name}</strong>
          <div className="muted small">
            {active ? `Cycle ${w.cycles.length} · ${last.pos}/${w.ids.length} done` : last ? `${w.cycles.length} cycle${w.cycles.length > 1 ? 's' : ''} finished` : 'Not started'}
          </div>
        </div>
        <LinkButton href={`#/puzzles/woodpecker/${w.id}`} variant={active ? 'primary' : 'secondary'} size="sm" icon="play">
          {active ? 'Continue' : `Cycle ${w.cycles.length + 1}`}
        </LinkButton>
      </div>
      {w.cycles.some((c) => c.finishedAt) && (
        <div className="wp-cycles">
          {w.cycles
            .filter((c) => c.finishedAt)
            .map((c, i) => (
              <div key={i} className="wp-cycle">
                <span className="muted xsmall">Cycle {i + 1}</span>
                <strong className="small">{formatMs(c.ms)}</strong>
                <span className="xsmall">{Math.round((c.solved / Math.max(1, c.pos)) * 100)}% right</span>
              </div>
            ))}
        </div>
      )}
      <button
        className="linkish xsmall muted"
        onClick={() => {
          if (confirm(`Delete “${w.name}” and its cycle history?`)) deleteWoodpecker(w.id);
        }}
      >
        Delete set
      </button>
    </div>
  );
}

function WoodpeckerRun({ setId }: { setId: string }) {
  const set = useStore((s) => s.puzzles.sets.find((w) => w.id === setId));
  const { list, error } = usePuzzles();
  const [showing, setShowing] = useState<string | null>(null);
  const [, force] = useState(0);

  if (!set)
    return (
      <div className="page narrow">
        <EmptyState icon="search" title="Set not found" action={<LinkButton href="#/puzzles/woodpecker">Woodpecker sets</LinkButton>}>
          It may have been deleted.
        </EmptyState>
      </div>
    );
  if (error) return <div className="page narrow">{error}</div>;
  if (!list)
    return (
      <div className="page narrow pz-loading">
        <Spinner /> Loading puzzles…
      </div>
    );

  const last = set.cycles[set.cycles.length - 1];
  const prevDone = set.cycles.filter((c) => c.finishedAt);
  const active = last && !last.finishedAt;

  if (!active && !showing) {
    const prev = prevDone[prevDone.length - 1];
    const restHours = prev?.finishedAt ? (Date.now() - prev.finishedAt) / 3600000 : 99;
    return (
      <div className="page narrow wp-start">
        <nav className="crumbs">
          <a href="#/puzzles/woodpecker">Woodpecker</a>
          <Icon name="right" size={14} />
          <span>{set.name}</span>
        </nav>
        <section className="card">
          {prev ? (
            <>
              <span className="kicker">Cycle {prevDone.length} finished</span>
              <h1 className="h2">
                {formatMs(prev.ms)} · {Math.round((prev.solved / Math.max(1, prev.pos)) * 100)}% right
              </h1>
              {prevDone.length > 1 && (
                <p className="small">
                  Cycle {prevDone.length - 1} took {formatMs(prevDone[prevDone.length - 2].ms)} –{' '}
                  {prev.ms < prevDone[prevDone.length - 2].ms ? 'you’re getting faster.' : 'take your time, accuracy first.'}
                </p>
              )}
              <p>
                <strong>Next: cycle {prevDone.length + 1}.</strong> Aim to finish in about <strong>{formatMs(prev.ms / 2)}</strong>.
                {restHours < 20 && ' The method works best with a day’s rest between cycles.'}
              </p>
            </>
          ) : (
            <p>Ready for cycle 1? Be accurate – calculate every line before you move.</p>
          )}
          <div className="btn-row">
            <Button
              variant="primary"
              icon="play"
              onClick={() => {
                startCycle(set.id);
                force((x) => x + 1);
              }}
            >
              Start cycle {set.cycles.length + 1}
            </Button>
            <LinkButton href="#/puzzles/woodpecker">All sets</LinkButton>
          </div>
        </section>
      </div>
    );
  }

  const pos = showing ? set.ids.indexOf(showing) : last.pos;
  const id = showing ?? set.ids[last.pos];
  const puzzle = list.find((p) => p.id === id);
  if (!puzzle)
    return (
      <div className="page narrow">
        <EmptyState icon="alert" title="Puzzle missing" action={<Button onClick={() => recordWoodpecker(set.id, false, 0)}>Skip it</Button>}>
          This puzzle is no longer in the collection.
        </EmptyState>
      </div>
    );

  const header = (
    <SessionBar
      title={`Woodpecker: ${set.name}`}
      detail={`Cycle ${set.cycles.length} · puzzle ${pos + 1} of ${set.ids.length}`}
      progress={(pos + 1) / set.ids.length}
      endHref="#/puzzles/woodpecker"
    >
      <span className="pz-badge">{formatMs(last?.ms ?? 0)}</span>
    </SessionBar>
  );

  return (
    <PuzzlePlayer
      key={set.cycles.length + ':' + id}
      puzzle={puzzle}
      onDone={(r) => {
        setShowing(id);
        recordWoodpecker(set.id, r.ok, r.ms);
      }}
      onNext={() => setShowing(null)}
      nextLabel={pos + 1 >= set.ids.length ? 'Finish cycle' : 'Next puzzle'}
      missNote="It comes back next cycle – that’s how Woodpecker works."
      header={header}
      info={
        <div className="card tight pz-info">
          <div className="progress">
            <i style={{ transform: `scaleX(${(pos + 1) / set.ids.length})` }} />
          </div>
          <p className="xsmall muted no-margin wp-hint">Woodpecker puzzles don’t change your rating – you’ll see them again next cycle.</p>
        </div>
      }
    />
  );
}
