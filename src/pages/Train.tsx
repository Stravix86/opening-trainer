import { useEffect, useMemo, useRef, useState } from 'react';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { Board, parseShapes } from '../components/Board';
import { Button, EmptyState, Icon, LinkButton, SideBadge, Tabs } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sanSquares, sideAtPly, sideName, tryMove, type Side } from '../lib/chess';
import { nameLine, positionName } from '../lib/libraryIndex';
import { href, parseMovesParam, replaceQuery, useRoute } from '../lib/router';
import {
  INTERVAL_DAYS,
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

export function TrainPage() {
  const route = useRoute();
  const reps = useStore((s) => s.repertoires);
  const training = useStore((s) => s.training);
  const repParam = route.query.get('rep') ?? 'all';
  const lineParam = parseMovesParam(route.query.get('line'));
  const [session, setSession] = useState<Item[] | null>(null);
  const [filter, setFilter] = useState<'all' | Mastery | 'due'>('all');

  const selected = repParam === 'all' ? reps : reps.filter((r) => r.id === repParam);
  const items: (Item & { p?: LineProgress })[] = useMemo(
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
    const rep = reps.find((r) => r.id === repParam);
    if (!rep) return;
    started.current = true;
    // the requested line may be a prefix of stored lines: train every line that starts with it
    const key = lineParam.join(' ');
    const matches = allLines(rep.root).filter((l) => l.join(' ').startsWith(key));
    const lines = matches.length ? matches : [];
    if (lines.length) setSession(lines.map((line) => ({ repId: rep.id, repName: rep.name, side: rep.side, line })));
    replaceQuery({ line: undefined });
  }, [lineParam, repParam, reps]);

  if (session)
    return (
      <div className="page">
        <Session items={session} onExit={() => setSession(null)} />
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

  const counts = { due: 0, new: 0, struggling: 0, learning: 0, known: 0 } as Record<'due' | Mastery, number>;
  for (const it of items) {
    counts[mastery(it.p)]++;
    if (isDue(it.p)) counts.due++;
  }
  const soon = items.filter((it) => it.p && !isDue(it.p) && it.p.due - Date.now() < 7 * DAY).length;

  const visible = items.filter((it) => (filter === 'all' ? true : filter === 'due' ? isDue(it.p) : mastery(it.p) === filter));
  const order: Record<Mastery, number> = { struggling: 0, new: 1, learning: 2, known: 3 };
  const dueItems = items
    .filter((it) => isDue(it.p))
    .sort((a, b) => order[mastery(a.p)] - order[mastery(b.p)] || (a.p?.due ?? 0) - (b.p?.due ?? 0));
  const weak = items.filter((it) => mastery(it.p) === 'struggling');
  const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Train</h1>
          <p className="lead">Play through your lines from memory. The other side’s moves are played for you.</p>
        </div>
      </div>

      <div className="chips rep-chips" role="group" aria-label="Choose repertoire">
        <button className={`chip ${repParam === 'all' ? 'active' : ''}`} onClick={() => replaceQuery({ rep: undefined })}>
          All repertoires
        </button>
        {reps.map((r) => (
          <button key={r.id} className={`chip ${repParam === r.id ? 'active' : ''}`} onClick={() => replaceQuery({ rep: r.id })}>
            <span className={`dot side-${r.side}`} /> {r.name}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <EmptyState icon="tree" title="This repertoire is empty" action={<LinkButton href={`#/repertoire/${selected[0]?.id ?? ''}`}>Add moves</LinkButton>}>
          Add some lines before training.
        </EmptyState>
      ) : (
        <>
          <div className="train-hero card">
            <div className="train-hero-main">
              <div className="big-num">{counts.due}</div>
              <div>
                <strong>{counts.due === 1 ? 'line is due for review' : 'lines are due for review'}</strong>
                <div className="muted small">
                  {counts.due === 0
                    ? `All caught up.${soon ? ` ${soon} line${soon > 1 ? 's' : ''} come${soon > 1 ? '' : 's'} back within a week.` : ''}`
                    : `Includes ${counts.new} not yet trained and ${counts.struggling} that need practice.`}
                </div>
              </div>
            </div>
            <div className="btn-row">
              <Button variant="primary" size="lg" icon="play" disabled={!dueItems.length} onClick={() => setSession(dueItems)}>
                Start review
              </Button>
              {weak.length > 0 && (
                <Button icon="target" onClick={() => setSession(weak)}>
                  Practise weak lines ({weak.length})
                </Button>
              )}
              <Button variant="ghost" icon="retry" onClick={() => setSession(shuffle(items))}>
                Practise all ({items.length})
              </Button>
            </div>
          </div>

          <div className="grid cols-4 mastery-cards">
            {(['known', 'learning', 'struggling', 'new'] as Mastery[]).map((m) => (
              <button key={m} className={`card mastery-card m-${m} ${filter === m ? 'selected' : ''}`} onClick={() => setFilter(filter === m ? 'all' : m)}>
                <span className="mc-num">{counts[m]}</span>
                <span className="mc-label">{MASTERY_LABEL[m]}</span>
              </button>
            ))}
          </div>

          <details className="srs-explain card tight">
            <summary>
              <Icon name="info" size={16} /> How the review schedule works (spaced repetition)
            </summary>
            <p className="small">
              Each line moves up a stage every time you play it from memory without a mistake, and waits longer before it
              comes back: {INTERVAL_DAYS.slice(1).map((d, i) => `stage ${i + 1} → ${d} day${d > 1 ? 's' : ''}`).join(', ')}.
              Any mistake (or revealing the answer) drops the line back to stage 0 and makes it due again right away. A line
              counts as <strong>Known well</strong> from stage 3 onwards.
            </p>
          </details>

          <div className="card">
            <div className="panel-head">
              <h3>Lines</h3>
              <Tabs
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: `All ${items.length}` },
                  { value: 'due', label: `Due ${counts.due}` },
                ]}
              />
            </div>
            {visible.length === 0 ? (
              <p className="muted small">No lines in this group.</p>
            ) : (
              <div className="line-table">
                {visible.map((it) => {
                  const named = positionName(nameLine(it.line));
                  return (
                    <div key={it.repId + it.line.join(' ')} className="line-row">
                      <div className="line-info">
                        <div className="row-gap">
                          <span className={`dot side-${it.side}`} title={sideName(it.side)} />
                          <strong>{named || it.repName}</strong>
                        </div>
                        <div className="mono small muted line-moves">{formatLine(it.line)}</div>
                      </div>
                      <div className="line-meta">
                        <MasteryBadge m={mastery(it.p)} />
                        <Stage p={it.p} />
                        <span className={`small ${isDue(it.p) ? 'due-now' : 'muted'}`}>{relDue(it.p)}</span>
                        {it.p && (
                          <span className="muted small" title="Clean runs / attempts">
                            {it.p.passes}/{it.p.attempts} clean
                          </span>
                        )}
                      </div>
                      <Button size="sm" icon="play" onClick={() => setSession([it])}>
                        Practise
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */

interface Result {
  item: Item;
  pass: boolean;
  mistakes: number;
}

function Session({ items, onExit }: { items: Item[]; onExit: () => void }) {
  const [queue, setQueue] = useState(items);
  const [idx, setIdx] = useState(0);
  const [ply, setPly] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [wrongHere, setWrongHere] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'bad' | 'info' | 'good'; text: string } | null>(null);
  const [flash, setFlash] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Result[]>([]);
  const [recorded, setRecorded] = useState(false);
  const requeued = useRef(new Set<string>());
  // First time with a line (new, imported, or newly extended): show it with arrows before quizzing.
  const needsGuide = (it?: Item) => {
    if (!it) return false;
    const pr = getState().training[trainKey(it.repId, it.line)];
    return !pr || !!pr.guide;
  };
  const [guided, setGuided] = useState(() => needsGuide(items[0]));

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

  // Opponent auto-moves
  useEffect(() => {
    if (finished || done || yourTurn) return;
    const t = setTimeout(() => setPly((p) => p + 1), guided ? (ply === 0 ? 700 : 1000) : ply === 0 ? 500 : 550);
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
    recordResult(item.repId, item.line, pass);
    setRecorded(true);
    setResults((r) => [...r, { item, pass, mistakes }]);
    const k = item.repId + '|' + item.line.join(' ');
    if (!pass && !requeued.current.has(k)) {
      requeued.current.add(k);
      setQueue((q) => [...q, item]);
    }
  }, [done, recorded, item, mistakes, revealed]);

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
          <Button variant="primary" onClick={onExit}>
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
      <div className="session-top">
        <button className="link" onClick={onExit}>
          <Icon name="left" size={15} /> End session
        </button>
        <div className="session-progress">
          <div className="progress">
            <i style={{ transform: `scaleX(${progressPct / 100})` }} />
          </div>
          <span className="muted small">
            Line {idx + 1} of {queue.length}
          </span>
        </div>
      </div>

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
                        ? `Moved up to stage ${p?.box ?? 1}. Next review ${relDue(p)}.`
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
