import { SessionBar } from '../components/SessionBar';
import { useFocusMode } from '../lib/focus';
import { noteActivity, readResume, writeResume } from '../lib/resume';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Board } from '../components/Board';
import { Button, EmptyState, Icon, Spinner } from '../components/ui';
import { sideName, turnOf, type Side } from '../lib/chess';
import { applyUci, isMate, pickPuzzle, puzzleLine, usePuzzles, type Puzzle } from '../lib/puzzles';
import { replyFactor } from '../lib/settings';
import { playSound } from '../lib/sound';
import { useStore } from '../lib/store';

/**
 * Blind tactics: the board shows the position a few moves *before* the tactic.
 * Those moves are only written out – play them in your head, then find the tactic
 * by tapping squares on the old board (or typing the move).
 */

const DEPTHS = [1, 3, 5, 7] as const;
type Depth = (typeof DEPTHS)[number];
const DEPTH_KEY = 'ot.pz.blind.depth';
const STATS_KEY = 'ot.pz.blind';
const LEVEL_KEY = 'ot.pz.blind.level';
/** How hard the puzzles are, relative to your puzzle rating. */
const LEVELS = [
  { id: 'easy', label: 'Easy', offset: -400 },
  { id: 'medium', label: 'Medium', offset: -100 },
  { id: 'hard', label: 'Hard', offset: 250 },
  { id: 'expert', label: 'Expert', offset: 550 },
  { id: 'master', label: 'Master', offset: 850 },
] as const;
type Level = (typeof LEVELS)[number]['id'];
const readLevel = (): Level => {
  const v = localStorage.getItem(LEVEL_KEY);
  return LEVELS.some((l) => l.id === v) ? (v as Level) : 'medium';
};
interface BlindStats {
  tried: number;
  solved: number;
  streak: number;
  best: number;
}

const readDepth = (): Depth => {
  const n = Number(localStorage.getItem(DEPTH_KEY));
  return (DEPTHS as readonly number[]).includes(n) ? (n as Depth) : 3;
};
const readStats = (): BlindStats => {
  try {
    return { tried: 0, solved: 0, streak: 0, best: 0, ...JSON.parse(localStorage.getItem(STATS_KEY) || '{}') };
  } catch {
    return { tried: 0, solved: 0, streak: 0, best: 0 };
  }
};

/** The puzzle rating to aim for at a level: your puzzle rating moved up or down. */
function blindTarget(rating: number, level: Level): number {
  const off = LEVELS.find((l) => l.id === level)!.offset;
  return Math.round(Math.min(2900, Math.max(800, rating + off)) / 50) * 50;
}

export function BlindTacticsPage() {
  const { list, error } = usePuzzles();
  const rating = useStore((s) => s.puzzles.rating);
  const [depth, setDepthState] = useState<Depth>(readDepth);
  const [level, setLevelState] = useState<Level>(readLevel);
  const [cur, setCur] = useState<Puzzle | null>(null);
  const [stats, setStats] = useState<BlindStats>(readStats);
  const seen = useRef(new Set<string>());

  const next = (first = false) => {
    if (!list) return;
    // Coming back shows the same puzzle, if it wasn't finished.
    const saved = first ? readResume<{ id: string; depth: number }>('blind', 86400000) : null;
    const target = blindTarget(rating, level);
    const p = (saved && saved.depth === depth && list.find((x) => x.id === saved.id)) || pickPuzzle(list, { target, minMoves: (depth + 1) / 2, avoid: seen.current });
    if (p) {
      seen.current.add(p.id);
      writeResume('blind', { id: p.id, depth });
      noteActivity({ kind: 'blind', title: 'Blind tactics', detail: `${depth} moves to picture`, href: '#/puzzles/blind' });
    }
    setCur(p);
  };

  useEffect(() => {
    if (list) next(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, depth, level]);

  const onDone = (ok: boolean) => {
    setStats((s) => {
      const streak = ok ? s.streak + 1 : 0;
      const n = { tried: s.tried + 1, solved: s.solved + (ok ? 1 : 0), streak, best: Math.max(s.best, streak) };
      try {
        localStorage.setItem(STATS_KEY, JSON.stringify(n));
      } catch {
        /* ignore */
      }
      return n;
    });
  };

  const header = (
    <>
    <SessionBar
      title="Blind tactics"
      detail={stats.tried ? `${stats.solved} of ${stats.tried} solved${stats.streak > 0 ? ` · streak ${stats.streak}` : ''}` : 'Picture the moves, then find the tactic'}
      endHref="#/puzzles"
    >
      <details className="blind-opts">
        <summary className="chip">
          <Icon name="sliders" size={13} /> {LEVELS.find((l) => l.id === level)?.label} · {depth}
        </summary>
        <div className="blind-opts-pop card">
    <div className="blind-head">
      <label className="blind-level">
        <span className="muted small">Level</span>
        <select
          className="select select-sm"
          value={level}
          onChange={(e) => {
            const v = e.target.value as Level;
            localStorage.setItem(LEVEL_KEY, v);
            setLevelState(v);
          }}
          title={`Puzzles around ${blindTarget(rating, level)}`}
        >
          {LEVELS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label} (~{blindTarget(rating, l.id)})
            </option>
          ))}
        </select>
      </label>
      <span className="muted small nowrap">
        <span className="blind-depth-label">Moves to picture</span>
        <span className="blind-depth-short">Moves</span>
      </span>
      <div className="seg seg-sm" role="radiogroup" aria-label="Moves to picture">
        {DEPTHS.map((d) => (
          <button
            key={d}
            role="radio"
            aria-checked={depth === d}
            className={depth === d ? 'active' : ''}
            onClick={() => {
              localStorage.setItem(DEPTH_KEY, String(d));
              setDepthState(d);
            }}
          >
            {d}
          </button>
        ))}
      </div>
    </div>
        </div>
      </details>
    </SessionBar>
    </>
  );

  if (error)
    return (
      <div className="page narrow">
        <EmptyState icon="alert" title="Couldn’t load puzzles" action={<Button onClick={() => location.reload()}>Try again</Button>}>
          {error}
        </EmptyState>
      </div>
    );
  if (!list || cur === null)
    return (
      <div className="page pz-play">
        {header}
        <div className="blind-wait">{list && cur === null ? 'No puzzles left at this length – try another one.' : <Spinner />}</div>
      </div>
    );
  return <BlindPlayer key={`${cur.id}:${depth}:${level}`} puzzle={cur} depth={depth} header={header} onDone={onDone} onNext={() => next()} />;
}

function BlindPlayer({ puzzle, depth, header, onDone, onNext }: { puzzle: Puzzle; depth: Depth; header: React.ReactNode; onDone: (ok: boolean) => void; onNext: () => void }) {
  useFocusMode(true);
  const line = useMemo(() => puzzleLine(puzzle), [puzzle]);
  const N = line.sans.length;
  const solver: Side = turnOf(line.fens[1]);
  // `known` plies are written out; the next one is the solver's to find.
  const [known, setKnown] = useState<number>(depth);
  const [sel, setSel] = useState<string | null>(null);
  const [flash, setFlash] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const [slipped, setSlipped] = useState(false);
  const [peek, setPeek] = useState(false);
  const [peeked, setPeeked] = useState(false);
  const [done, setDone] = useState<null | { ok: boolean; revealed?: boolean; alt?: string }>(null);
  const [view, setView] = useState(N);
  const [typed, setTyped] = useState('');
  const busy = useRef(false);
  const yourTurn = !done && !busy.current && known < N && known % 2 === 1;

  useEffect(() => {
    if (!Object.keys(flash).length) return;
    const t = setTimeout(() => setFlash({}), 650);
    return () => clearTimeout(t);
  }, [flash]);

  const finish = (ok: boolean, extra: { revealed?: boolean; alt?: string } = {}) => {
    setDone({ ok, ...extra });
    setView(N);
    setPeek(false);
    setSel(null);
    if (ok) playSound('solved');
    else if (extra.revealed) playSound('failed');
    onDone(ok);
  };

  const tryUci = (uci: string) => {
    if (!yourTurn) return;
    const fen = line.fens[known];
    const want = puzzle.moves[known];
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    let r = applyUci(fen, uci);
    if (!r && uci.length === 4) r = applyUci(fen, uci + 'q');
    if (uci.slice(0, 4) === want.slice(0, 4)) {
      playSound('correct');
      setFlash({ [to]: 'hl-good' });
      setMsg({ tone: 'good', text: `${line.sans[known]} – right.` });
      const nextPly = known + 1;
      setKnown(nextPly);
      if (nextPly >= N) return finish(!slipped && !peeked);
      busy.current = true;
      setTimeout(() => {
        busy.current = false;
        setKnown(nextPly + 1);
        setMsg({ tone: 'info', text: `${sideName(solver === 'w' ? 'b' : 'w')} answered ${line.sans[nextPly]}. Keep going.` });
        if (nextPly + 1 >= N) finish(!slipped && !peeked);
      }, 650 * replyFactor());
      return;
    }
    if (r && isMate(r.fen)) {
      playSound('correct');
      setKnown(N);
      return finish(!slipped && !peeked, { alt: r.san });
    }
    if (!r) {
      const piece = new Chess(fen).get(from as Square);
      setMsg({
        tone: 'bad',
        text:
          !piece || piece.color !== solver
            ? `After those moves there’s no ${sideName(solver).toLowerCase()} piece on ${from}. Picture the position again.`
            : `That move isn’t possible in the position after those moves.`,
      });
      playSound('wrong');
      return;
    }
    setSlipped(true);
    setFlash({ [to]: 'hl-bad' });
    playSound('wrong');
    setMsg({ tone: 'bad', text: `${r.san} isn’t it. Try again – or peek at the board.` });
  };

  const onSquare = (sq: string) => {
    if (!yourTurn) return;
    const own = (() => {
      const p = new Chess(line.fens[known]).get(sq as Square);
      return !!p && p.color === solver;
    })();
    if (!sel || sel === sq) {
      setSel(sel === sq ? null : sq);
      return;
    }
    if (own) {
      // Tapped another of your pieces: switch to it.
      setSel(sq);
      return;
    }
    setSel(null);
    tryUci(sel + sq);
  };

  const submitTyped = () => {
    const t = typed.trim();
    if (!t) return;
    const clean = t.replace(/0/g, 'O');
    // Phones like to type "nf3": try it as written, then with a capital piece letter.
    for (const cand of [clean, clean[0].toUpperCase() + clean.slice(1)]) {
      try {
        const m = new Chess(line.fens[known]).move(cand);
        setTyped('');
        tryUci(m.from + m.to + (m.promotion ?? ''));
        return;
      } catch {
        /* try the next spelling */
      }
    }
    setMsg({ tone: 'bad', text: `Couldn’t read “${t}” as a move here. Type it like Nf3, exd5 or O-O.` });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT')) return;
      if (e.key === 'Enter' && done) {
        e.preventDefault();
        onNext();
      } else if (done && e.key === 'ArrowLeft') setView((v) => Math.max(0, v - 1));
      else if (done && e.key === 'ArrowRight') setView((v) => Math.min(N, v + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The board: the old position while solving; the real one while peeking or once done.
  const boardPly = done ? view : peek ? known : 0;
  const boardFen = line.fens[boardPly];
  const lastMove = boardPly > 0 ? (line.squares[boardPly - 1] as [string, string]) : undefined;
  const highlights = { ...(sel && !done ? { [sel]: 'hl-sel' } : {}), ...flash };

  // Written moves, numbered from the puzzle's real move number.
  const startNo = Number(line.fens[0].split(' ')[5]) || 1;
  const firstBlack = turnOf(line.fens[0]) === 'b';
  const shownMoves = line.sans.slice(0, done ? N : known);
  const tokens = shownMoves.map((san, i) => {
    const black = firstBlack ? i % 2 === 0 : i % 2 === 1;
    const no = startNo + Math.floor((i + (firstBlack ? 1 : 0)) / 2);
    const prefix = !black ? `${no}.` : i === 0 ? `${no}…` : '';
    const kind = i < depth ? 'given' : i % 2 === 1 ? 'mine' : 'theirs';
    return { prefix, san, kind, i };
  });

  return (
    <div className="page pz-play blind">
      {header}
      <div className="board-layout">
        <div className="board-col">
          {!done && (
            <div className="blind-top">
              <span className="blind-top-say">
                Picture these, then find <strong>{sideName(solver)}’s</strong> best move{peek ? ' (peeking)' : ''}:
              </span>
              <div className="blind-moves mono">
                {tokens.map((t) => (
                  <span key={t.i} className={`bm ${t.kind}`}>
                    {t.prefix && <span className="bm-no">{t.prefix}</span>}
                    {t.san}
                  </span>
                ))}
                {known < N && <span className="bm ask">{known % 2 === 1 ? '?' : '…'}</span>}
              </div>
            </div>
          )}
          <Board
            fen={boardFen}
            orientation={solver}
            movable={null}
            onSquare={onSquare}
            lastMove={lastMove}
            highlights={highlights}
            evalBar={false}
            className={!done && !peek ? 'blind-board' : ''}
          />
          <div className={`board-controls ${done ? '' : 'hide-phone'}`}>
            <button className="icon-btn step-btn" onClick={() => setView((v) => Math.max(0, v - 1))} disabled={!done} aria-label="Previous move">
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={() => setView((v) => Math.min(N, v + 1))} disabled={!done} aria-label="Next move">
              <Icon name="right" />
            </button>
            <span className="grow" />
            {!done && (
              <span className="muted small">{peek ? 'Showing the real position' : 'Board shows the start – the moves aren’t on it'}</span>
            )}
          </div>
        </div>

        <div className="side-col">
          <div className={`card pz-bubble ${done ? (done.ok ? 'ok' : 'miss') : ''}`}>
            {!done && (
              <p className="pz-say hide-phone">
                <span>
                  Play these moves in your head, then <strong>find the best move for {sideName(solver)}</strong>.
                </span>
              </p>
            )}
            <div className={`blind-moves mono ${done ? '' : 'hide-phone'}`} aria-live="polite">
              {tokens.map((t) => (
                <span key={t.i} className={`bm ${t.kind} ${done && t.i === view - 1 ? 'at' : ''}`} onClick={() => done && setView(t.i + 1)}>
                  {t.prefix && <span className="bm-no">{t.prefix}</span>}
                  {t.san}
                </span>
              ))}
              {!done && known < N && <span className="bm ask">{known % 2 === 1 ? '?' : '…'}</span>}
            </div>

            {!done ? (
              <>
                {msg && <p className={`pz-msg ${msg.tone}`}>{msg.text}</p>}
                <p className="muted small blind-how">
                  {sel ? (
                    <>
                      From <strong className="mono">{sel}</strong> – now tap where it goes.
                    </>
                  ) : (
                    'Tap the square your piece is on after those moves, then where it goes. Or type the move.'
                  )}
                </p>
                <form
                  className="blind-type"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitTyped();
                  }}
                >
                  <input
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    placeholder="Type a move, e.g. Qxf7+"
                    aria-label="Type your move"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    disabled={!yourTurn}
                  />
                  <Button size="sm" type="submit" disabled={!yourTurn || !typed.trim()}>
                    Play
                  </Button>
                </form>
                <div className="btn-row">
                  <Button
                    size="sm"
                    icon="eye"
                    variant={peek ? 'primary' : 'secondary'}
                    onClick={() => {
                      setPeek((p) => !p);
                      setPeeked(true);
                      setSel(null);
                    }}
                  >
                    {peek ? 'Hide the board' : 'Peek at the board'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setKnown(N);
                      finish(false, { revealed: true });
                    }}
                  >
                    Show solution
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="blind-result">
                  <strong>
                    {done.ok
                      ? 'Solved blind!'
                      : done.revealed
                        ? 'Here’s the solution.'
                        : peeked
                          ? 'Solved – with a peek.'
                          : 'Solved – after a slip.'}
                  </strong>{' '}
                  {done.alt ? `${done.alt} is checkmate too.` : 'Step through the moves to see the real position.'}
                </p>
                <div className="btn-row">
                  <Button variant="primary" icon="right" onClick={onNext}>
                    Next puzzle
                  </Button>
                  <a className="small" href={`https://lichess.org/training/${puzzle.id}`} target="_blank" rel="noreferrer">
                    On Lichess <Icon name="external" size={12} />
                  </a>
                </div>
              </>
            )}
          </div>
          <details className="card blind-help">
            <summary>How blind tactics work</summary>
            <p className="small">
              The board is frozen a few moves before the tactic. Read the moves, move the pieces in your mind, and find the winning idea as if
              you were calculating in a game. Start with 1 move; when that feels easy, try 3, then 5. On a computer, right-click and drag to draw arrows
              if it helps you keep track.
            </p>
          </details>
        </div>
      </div>
    </div>
  );
}
