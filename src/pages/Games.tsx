import { useEffect, useMemo, useRef, useState } from 'react';
import { connectLichess, useLichessAuth } from '../lib/lichessAuth';
import { Board } from '../components/Board';
import { AddToRepertoireDialog } from '../components/AddToRepertoire';
import { Button, Dots, EmptyState, Icon, LinkButton, SideBadge, Spinner, Tag, toast } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sideName, type Side } from '../lib/chess';
import { countTree, findLeaks, gamesTree, loadGames, openingStats, playerPositions, type Game, type Leak, type OpeningStat, type Site } from '../lib/games';
import { nameLine, positionName } from '../lib/libraryIndex';
import { getLesson } from '../data/lessons';
import { href, movesParam, navigate } from '../lib/router';
import { addLine, createRepertoire, dueMistakes, mergeTree, saveMistakes, useStore } from '../lib/store';
import { findMistakes } from '../lib/mistakes';
import { checkRepertoire, type Deviation } from '../lib/repCheck';
import { MASTERS, type Master } from '../data/masters';
import { LEGENDS, type Legend } from '../data/legends';
import { PlayerPhoto } from '../components/PlayerPhoto';
import { allEntries, SLOT_LABEL } from '../data/styles';
import { EntryCard } from './Discover';
import { getOpening } from '../data/openings';

const pctText = (x: number) => `${Math.round(x * 100)}%`;

/* =====================================================================
   Shared bits
   ===================================================================== */

function ScoreBar({ wins, draws, losses }: { wins: number; draws: number; losses: number }) {
  const t = wins + draws + losses || 1;
  return (
    <div className="scorebar" title={`${wins} won · ${draws} drawn · ${losses} lost`}>
      <span className="sb-w" style={{ width: `${(wins / t) * 100}%` }} />
      <span className="sb-d" style={{ width: `${(draws / t) * 100}%` }} />
      <span className="sb-l" style={{ width: `${(losses / t) * 100}%` }} />
    </div>
  );
}

/** Library match for a line: opening, variation, difficulty ratings and lesson link. */
function LibraryMatch({ line, compact }: { line: string[]; compact?: boolean }) {
  const named = nameLine(line);
  if (!named)
    return <span className="muted xsmall">Not in the library yet – difficulty not rated.</span>;
  const ratings = named.variation?.ratings;
  const lesson = getLesson(named.opening.id);
  return (
    <div className={`libmatch ${compact ? 'compact' : ''}`}>
      <a href={`#/opening/${named.opening.id}`} className="small strong">
        {positionName(named)}
      </a>
      {ratings ? (
        <span className="libmatch-r xsmall muted">
          Theory <Dots value={ratings.theory} tone={ratings.theory >= 4 ? 'warn' : 'neutral'} /> Difficulty{' '}
          <Dots value={ratings.difficulty} tone={ratings.difficulty >= 4 ? 'warn' : 'neutral'} />
        </span>
      ) : (
        <span className="xsmall muted">Level: {named.opening.level}</span>
      )}
      {lesson && !compact && (
        <a className="xsmall" href={href(`/lesson/${named.opening.id}`, { chapter: named.variation?.chapter })}>
          Open the lesson →
        </a>
      )}
    </div>
  );
}

function useGames(jobs: { site: Site; user: string }[], max: number, run: number) {
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'ok' | 'error'; games: Game[]; progress: number; errors: string[] }>({
    status: 'idle',
    games: [],
    progress: 0,
    errors: [],
  });
  const key = JSON.stringify(jobs) + max + ':' + run;
  useEffect(() => {
    if (!jobs.length || run === 0) return;
    const ctrl = new AbortController();
    setState({ status: 'loading', games: [], progress: 0, errors: [] });
    (async () => {
      const all: Game[] = [];
      const errors: string[] = [];
      for (const j of jobs) {
        try {
          const before = all.length;
          const g = await loadGames(j.site, j.user, max, (n) => setState((s) => ({ ...s, progress: before + n })), ctrl.signal);
          all.push(...g);
        } catch (e) {
          if ((e as Error).name === 'AbortError') return;
          errors.push(e instanceof Error ? e.message : String(e));
        }
      }
      if (!ctrl.signal.aborted) setState({ status: all.length ? 'ok' : 'error', games: all, progress: all.length, errors: all.length ? errors : errors.length ? errors : ['No standard games found.'] });
    })();
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

function ImportFromGames({ games, who, defaultName }: { games: Game[]; who: string; defaultName: (s: Side) => string }) {
  const [depth, setDepth] = useState(14);
  const trees = useMemo(
    () => ({ w: gamesTree(games, 'w', depth, 2, who), b: gamesTree(games, 'b', depth, 2, who) }),
    [games, depth, who],
  );
  const make = (side: Side) => {
    const tree = trees[side];
    const r = createRepertoire(defaultName(side), side);
    const added = mergeTree(r.id, tree);
    toast(`Created “${r.name}” with ${added} moves`, { action: { label: 'Train it', href: href('/train/lines', { rep: r.id }) } });
    navigate(`/repertoire/${r.id}`);
  };
  return (
    <div className="card import-games">
      <div className="panel-head">
        <h3>Turn these games into a repertoire</h3>
        <select className="select select-sm" value={depth} onChange={(e) => setDepth(+e.target.value)} aria-label="Depth">
          <option value={10}>5 moves deep</option>
          <option value={14}>7 moves deep</option>
          <option value={20}>10 moves deep</option>
        </select>
      </div>
      <p className="muted small">
        Takes the move {who === 'You' ? 'you' : who} played most often in each position (seen in at least 2 games) and the most common replies,
        then sets it up for spaced-repetition training.
      </p>
      <div className="btn-row">
        {(['w', 'b'] as Side[]).map((s) => (
          <Button key={s} icon="plus" variant={s === 'w' ? 'primary' : 'secondary'} disabled={!countTree(trees[s])} onClick={() => make(s)}>
            {sideName(s)} repertoire · {countTree(trees[s])} moves
          </Button>
        ))}
      </div>
    </div>
  );
}

function OpeningRows({ stats, showMatch = true, onlyWeak }: { stats: OpeningStat[]; showMatch?: boolean; onlyWeak?: boolean }) {
  const [adding, setAdding] = useState<OpeningStat | null>(null);
  if (!stats.length) return <p className="muted small">Nothing here.</p>;
  return (
    <div className="orow-list">
      {stats.map((s) => (
        <div key={s.color + s.name} className={`orow ${onlyWeak ? 'weak' : ''}`}>
          <div className="orow-main">
            <div className="row-gap">
              <SideBadge side={s.color} />
              <strong className="orow-name">{s.name}</strong>
            </div>
            <div className="mono xsmall muted clamp-1">{formatLine(s.line)}</div>
            {showMatch && <LibraryMatch line={s.line} compact />}
          </div>
          <div className="orow-score">
            <ScoreBar wins={s.wins} draws={s.draws} losses={s.losses} />
            <div className="xsmall">
              <strong className={s.score < 0.45 ? 'bad-text' : s.score > 0.55 ? 'ok-text' : ''}>{pctText(s.score)}</strong>{' '}
              <span className="muted">
                in {s.games} game{s.games > 1 ? 's' : ''} · {s.wins}W {s.draws}D {s.losses}L
              </span>
            </div>
          </div>
          <div className="orow-actions">
            <LinkButton size="sm" variant="ghost" icon="compass" href={href('/explorer', { moves: movesParam(s.line.slice(0, 8)), side: s.color })}>
              Explore
            </LinkButton>
            <Button size="sm" variant="ghost" icon="plus" onClick={() => setAdding(s)}>
              Add
            </Button>
          </div>
        </div>
      ))}
      {adding && <AddToRepertoireDialog line={adding.line.slice(0, 10)} side={adding.color} suggestedName={adding.name} onClose={() => setAdding(null)} />}
    </div>
  );
}

function LeakCard({ leak }: { leak: Leak }) {
  const [adding, setAdding] = useState<string[] | null>(null);
  const p = leak.pos;
  const line = p.path;
  const named = nameLine([...line, leak.masterTop.san]);
  return (
    <div className="leak">
      <div className="leak-board">
        <Board preview fen={p.fen} orientation={p.color} lastMove={lastMoveSquares(line)} />
      </div>
      <div className="leak-body">
        <div className="mono xsmall muted">{line.length ? formatLine(line) : 'Starting position'}</div>
        <p className="small">
          You played <span className="mono strong bad-text">{leak.played.san}</span> here {leak.played.n} times and scored{' '}
          <strong>{pctText(leak.played.score)}</strong>.{' '}
          {leak.playedShare === 0 ? 'Masters never chose it' : `Masters chose it in only ${(leak.playedShare * 100).toFixed(1)}% of games`} (
          {leak.masters.total.toLocaleString()} master games reached this position).
        </p>
        <p className="small">
          Their main move is <span className="mono strong ok-text">{leak.masterTop.san}</span> – {pctText(leak.masterTop.share)} of games, scoring{' '}
          {pctText(leak.masterTop.score)} for {sideName(p.color)}.
        </p>
        {named && (
          <p className="xsmall muted">
            Library: <a href={`#/opening/${named.opening.id}`}>{positionName(named)}</a>
          </p>
        )}
        <div className="btn-row">
          <Button size="sm" variant="primary" icon="plus" onClick={() => setAdding([...line, leak.masterTop.san])}>
            Learn {leak.masterTop.san} – add to repertoire
          </Button>
          <LinkButton size="sm" variant="ghost" icon="compass" href={href('/explorer', { moves: movesParam(line), side: p.color })}>
            See all options
          </LinkButton>
        </div>
      </div>
      {adding && <AddToRepertoireDialog line={adding} side={p.color} onClose={() => setAdding(null)} />}
    </div>
  );
}

/* =====================================================================
   My games
   ===================================================================== */

const NAMES_KEY = 'ot.usernames';
function readNames(): { lichess: string; chesscom: string } {
  try {
    return { lichess: '', chesscom: '', ...JSON.parse(localStorage.getItem(NAMES_KEY) || '{}') };
  } catch {
    return { lichess: '', chesscom: '' };
  }
}

export function MyGamesPage() {
  const saved = readNames();
  const [lichess, setLichess] = useState(saved.lichess);
  const [chesscom, setChesscom] = useState(saved.chesscom);
  const [max, setMax] = useState(200);
  const [jobs, setJobs] = useState<{ site: Site; user: string }[]>(() =>
    [
      ...(saved.lichess ? [{ site: 'lichess' as Site, user: saved.lichess }] : []),
      ...(saved.chesscom ? [{ site: 'chesscom' as Site, user: saved.chesscom }] : []),
    ],
  );
  const [run, setRun] = useState(jobs.length ? 1 : 0);
  // Signed in with Lichess: your username is filled in for you.
  const me = useLichessAuth().auth?.username ?? '';
  useEffect(() => {
    if (me && !lichess) setLichess(me);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);
  const st = useGames(jobs, max, run);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const l = lichess.trim();
    const c = chesscom.trim();
    if (!l && !c) return;
    try {
      localStorage.setItem(NAMES_KEY, JSON.stringify({ lichess: l, chesscom: c }));
    } catch {
      /* ignore */
    }
    setJobs([...(l ? [{ site: 'lichess' as Site, user: l }] : []), ...(c ? [{ site: 'chesscom' as Site, user: c }] : [])]);
    setRun((r) => r + 1);
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>My games</h1>
          <p className="lead">See which openings cost you points, where you leave master practice, and fix it with targeted lines.</p>
        </div>
      </div>
      <form className="card games-form" onSubmit={submit}>
        <label className="field">
          <span>Lichess username</span>
          <input className="input" value={lichess} onChange={(e) => setLichess(e.target.value)} placeholder="e.g. DrNykterstein" autoCapitalize="none" spellCheck={false} />
        </label>
        <label className="field">
          <span>Chess.com username</span>
          <input className="input" value={chesscom} onChange={(e) => setChesscom(e.target.value)} placeholder="e.g. hikaru" autoCapitalize="none" spellCheck={false} />
        </label>
        <label className="field">
          <span>Games per site</span>
          <select className="select" value={max} onChange={(e) => setMax(+e.target.value)}>
            <option value={100}>Last 100</option>
            <option value={200}>Last 200</option>
            <option value={400}>Last 400</option>
          </select>
        </label>
        <Button type="submit" variant="primary" icon="search" disabled={!lichess.trim() && !chesscom.trim()}>
          Analyse my openings
        </Button>
      </form>
      <p className="muted xsmall">
        {me ? (
          <>Signed in with Lichess as {me}. </>
        ) : (
          <>
            <button type="button" className="linkish xsmall" onClick={() => connectLichess()}>
              Sign in with Lichess
            </button>{' '}
            to fill in your username automatically.{' '}
          </>
        )}
        Usernames are only sent to Lichess / Chess.com to download your public games. Nothing is stored anywhere else.
      </p>

      {st.status === 'idle' && (
        <EmptyState icon="target" title="Enter a username to start">
          Use one or both sites. We read your recent standard games (bullet to classical) and group them by opening.
        </EmptyState>
      )}
      {st.status === 'loading' && (
        <div className="loading-row">
          <Spinner /> Downloading games… {st.progress > 0 && `${st.progress} so far`}
        </div>
      )}
      {st.status === 'error' && (
        <div className="notice notice-warn">
          <Icon name="alert" size={16} />
          <div>{st.errors.join(' ')}</div>
        </div>
      )}
      {st.status === 'ok' && <Report games={st.games} who="You" errors={st.errors} />}
    </div>
  );
}

/* ---------- your games vs your repertoire ---------- */

function DeviationCard({ d }: { d: Deviation }) {
  const n = d.games.length;
  const fen = useMemo(() => fenAfter(d.line), [d.line]);
  const at = formatLine([d.played], d.line.length);
  const prep = d.expected.map((e) => formatLine([e], d.line.length)).join(' or ');
  const last = d.games.reduce((a, g) => (g.at > a.at ? g : a), d.games[0]);
  return (
    <div className="leak dev-card">
      <div className="leak-board">
        <Board preview fen={fen} orientation={d.color} lastMove={lastMoveSquares(d.line)} />
      </div>
      <div className="leak-body">
        <div className="mono xsmall muted">{d.line.length ? formatLine(d.line) : 'Starting position'}</div>
        {d.who === 'you' ? (
          <p className="small">
            <Tag tone="warn">You left your prep</Tag> You played <span className="mono strong bad-text">{at}</span>
            {n > 1 ? ` in ${n} games` : ''}; your repertoire <em>{d.repName}</em> has <span className="mono strong ok-text">{prep}</span>.
          </p>
        ) : (
          <p className="small">
            <Tag tone="accent">Not in your prep</Tag> Your opponent played <span className="mono strong">{at}</span>
            {n > 1 ? ` in ${n} games` : ''}. <em>{d.repName}</em> only covers <span className="mono">{prep}</span> here.
          </p>
        )}
        <div className="btn-row">
          {d.who === 'you' ? (
            <LinkButton size="sm" variant="primary" icon="play" href={href('/train', { rep: d.repId, line: movesParam([...d.line, d.expected[0]]) })}>
              Drill your line
            </LinkButton>
          ) : (
            <LinkButton size="sm" variant="primary" icon="plus" href={href(`/repertoire/${d.repId}`, { line: movesParam([...d.line, d.played]) })}>
              Add your reply
            </LinkButton>
          )}
          <LinkButton size="sm" variant="ghost" icon="compass" href={href('/explorer', { moves: movesParam([...d.line, d.played]), side: d.color })}>
            Explore
          </LinkButton>
          <a className="btn btn-ghost btn-sm" href={last.url} target="_blank" rel="noreferrer">
            <Icon name="external" size={15} /> Game
          </a>
        </div>
      </div>
    </div>
  );
}

function RepertoireCheck({ games }: { games: Game[] }) {
  const reps = useStore((s) => s.repertoires);
  const r = useMemo(() => checkRepertoire(games, reps), [games, reps]);
  const [all, setAll] = useState(false);
  if (!reps.some((x) => x.root.children.length))
    return (
      <section className="card">
        <h2 className="h3">
          <Icon name="tree" size={18} /> Your games vs your repertoire
        </h2>
        <p className="muted small">Save an opening to your repertoire and this shows where your games leave it – and whether it was you or your opponent.</p>
      </section>
    );
  const shown = all ? r.deviations.slice(0, 30) : r.deviations.slice(0, 5);
  return (
    <section className="card">
      <h2 className="h3">
        <Icon name="tree" size={18} /> Your games vs your repertoire
      </h2>
      {r.checked === 0 ? (
        <p className="muted small">
          None of these games used your repertoire{r.other ? ` – in ${r.other} you started with a different opening` : ''}.
        </p>
      ) : (
        <>
          <div className="rep-check-stats">
            <span>
              <strong>{pctText(r.followed / r.checked)}</strong> <span className="muted small">games stayed in prep</span>
            </span>
            <span>
              <strong>{r.youLeft}</strong> <span className="muted small">times you left it</span>
            </span>
            <span>
              <strong>{r.theyLeft}</strong> <span className="muted small">times they left it</span>
            </span>
            <span>
              <strong>{r.avgDepth.toFixed(1)}</strong> <span className="muted small">your moves from prep (avg)</span>
            </span>
          </div>
          <p className="muted small">
            {r.checked} games checked{r.other ? ` (${r.other} more were other openings)` : ''}. Most common first: drill the lines you forget, and add replies
            to the moves your opponents actually play.
          </p>
          {shown.map((d) => (
            <DeviationCard key={d.key} d={d} />
          ))}
          {r.deviations.length > 5 && (
            <button className="linkish small" onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show ${Math.min(30, r.deviations.length) - 5} more`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/* ---------- your own mistakes, as puzzles ---------- */

const SCAN_SIZES = [20, 50, 100];

function MistakeFinder({ games }: { games: Game[] }) {
  const saved = useStore((s) => s.mistakes);
  const [size, setSize] = useState(20);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [result, setResult] = useState<{ found: number; added: number; games: number } | null>(null);
  const [err, setErr] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const run = async () => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setErr('');
    setResult(null);
    setProgress([0, 1]);
    try {
      const n = Math.min(size, games.length);
      const found = await findMistakes(games, { games: n, signal: ctrl.signal, onProgress: (a, b) => setProgress([a, b]) });
      const added = saveMistakes(found);
      setResult({ found: found.length, added, games: n });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr((e as Error).message);
    } finally {
      if (!ctrl.signal.aborted) setProgress(null);
    }
  };
  const due = dueMistakes(saved).length;
  return (
    <section className="card">
      <div className="panel-head">
        <h2 className="h3">
          <Icon name="retry" size={18} /> Retry your mistakes
        </h2>
        {saved.length > 0 && (
          <LinkButton size="sm" variant={due ? 'primary' : 'ghost'} icon="play" href="#/games/mistakes">
            {due ? `Retry ${due}` : `${saved.length} saved`}
          </LinkButton>
        )}
      </div>
      <p className="muted small">
        Stockfish checks your moves in your latest games, right here on your device, and saves each position where your move threw away a good part of
        your chances. Then you get to find the better move – and the position keeps coming back until you do.
      </p>
      {progress ? (
        <div className="loading-row">
          <Spinner /> Checking position {Math.min(progress[0] + 1, progress[1])} of {progress[1]}…
          <button className="linkish small" onClick={() => abort.current?.abort()}>
            Stop
          </button>
        </div>
      ) : (
        <div className="btn-row">
          <select className="select select-sm" value={size} onChange={(e) => setSize(+e.target.value)} aria-label="How many games to check">
            {SCAN_SIZES.map((n) => (
              <option key={n} value={n}>
                Last {n} games
              </option>
            ))}
          </select>
          <Button variant={saved.length ? 'secondary' : 'primary'} icon="search" onClick={run}>
            Find my mistakes
          </Button>
        </div>
      )}
      {err && <p className="bad-text small">{err}</p>}
      {result && (
        <p className="small">
          {result.found === 0 ? (
            <span className="ok-text">No clear mistakes in the opening moves of your last {result.games} games. </span>
          ) : (
            <>
              Found <strong>{result.found}</strong> {result.found === 1 ? 'mistake' : 'mistakes'} in {result.games} games
              {result.added < result.found ? ` (${result.added} new)` : ''}.{' '}
              <a href="#/games/mistakes">Retry them now →</a>
            </>
          )}
        </p>
      )}
      <p className="muted xsmall">Only the first 15 or so moves of each game are downloaded, so this finds opening and early-middlegame mistakes.</p>
    </section>
  );
}

function Report({ games, who, errors }: { games: Game[]; who: string; errors: string[] }) {
  const stats = useMemo(() => openingStats(games), [games]);
  const [side, setSide] = useState<Side>('w');
  const weak = stats.filter((s) => s.games >= 3 && s.score < 0.45).sort((a, b) => b.losses - b.wins - (a.losses - a.wins));
  const asW = games.filter((g) => g.color === 'w');
  const asB = games.filter((g) => g.color === 'b');
  const score = (gs: Game[]) => (gs.length ? gs.reduce((a, g) => a + g.score, 0) / gs.length : 0);

  const [leaks, setLeaks] = useState<Leak[] | null>(null);
  const [leakProgress, setLeakProgress] = useState<[number, number] | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const check = async () => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setLeaks(null);
    const res = await findLeaks(playerPositions(games, 20), { onProgress: (a, b) => setLeakProgress([a, b]), signal: ctrl.signal });
    if (!ctrl.signal.aborted) {
      setLeaks(res);
      setLeakProgress(null);
    }
  };

  return (
    <div className="report">
      {errors.length > 0 && (
        <div className="notice notice-warn small">
          <Icon name="alert" size={16} />
          <div>{errors.join(' ')}</div>
        </div>
      )}
      <div className="report-summary">
        <div className="stat-tile">
          <span className="stat-n">{games.length}</span>
          <span className="muted small">games analysed</span>
        </div>
        <div className="stat-tile">
          <span className="stat-n">{pctText(score(asW))}</span>
          <span className="muted small">score as White ({asW.length})</span>
        </div>
        <div className="stat-tile">
          <span className="stat-n">{pctText(score(asB))}</span>
          <span className="muted small">score as Black ({asB.length})</span>
        </div>
      </div>

      {who === 'You' && <RepertoireCheck games={games} />}
      {who === 'You' && <MistakeFinder games={games} />}

      <section className="card">
        <h2 className="h3">
          <Icon name="alert" size={18} /> Openings that cost {who === 'You' ? 'you' : who} points
        </h2>
        <p className="muted small">At least 3 games and a score under 45%. Biggest minus first.</p>
        {weak.length ? <OpeningRows stats={weak.slice(0, 8)} onlyWeak /> : <p className="small ok-text">No opening with a clearly bad score – nice.</p>}
        {weak.length > 0 && (
          <p className="muted xsmall">
            Fix it two ways: learn the line properly (open the lesson or add the masters’ moves below), or switch to a different line in the same
            opening from the library.
          </p>
        )}
      </section>

      <section className="card">
        <div className="panel-head">
          <h2 className="h3">
            <Icon name="target" size={18} /> Where {who === 'You' ? 'you leave' : 'they leave'} master practice
          </h2>
          {!leakProgress && (
            <Button size="sm" variant={leaks ? 'ghost' : 'primary'} icon="search" onClick={check}>
              {leaks ? 'Check again' : 'Check my moves'}
            </Button>
          )}
        </div>
        <p className="muted small">
          Checks the positions you reach most often (3+ times, first 10 moves) against the Lichess Masters database and flags moves masters
          almost never play.
        </p>
        {leakProgress && (
          <div className="loading-row">
            <Spinner /> Comparing position {leakProgress[0] + 1} of {leakProgress[1]}…
          </div>
        )}
        {leaks && (leaks.length ? leaks.slice(0, 8).map((l) => <LeakCard key={l.pos.key} leak={l} />) : <p className="small ok-text">Your common moves all match master practice.</p>)}
      </section>

      <section className="card">
        <div className="panel-head">
          <h2 className="h3">All openings</h2>
          <div className="seg seg-sm">
            {(['w', 'b'] as Side[]).map((s) => (
              <button key={s} className={side === s ? 'active' : ''} onClick={() => setSide(s)}>
                As {sideName(s)}
              </button>
            ))}
          </div>
        </div>
        <OpeningRows stats={stats.filter((s) => s.color === side).slice(0, 20)} />
      </section>

      <ImportFromGames games={games} who={who} defaultName={(s) => `${who === 'You' ? 'My' : who + '’s'} ${sideName(s)} (from games)`} />
    </div>
  );
}

/* =====================================================================
   Masters
   ===================================================================== */

export function MastersPage({ handle }: { handle?: string }) {
  const legend = handle ? LEGENDS.find((l) => l.id === handle.toLowerCase()) : undefined;
  if (legend) return <LegendProfile key={legend.id} legend={legend} />;
  const master = handle ? MASTERS.find((m) => m.handle === handle.toLowerCase()) : undefined;
  if (handle && master) return <MasterProfile key={master.handle} master={master} />;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Play like a master</h1>
          <p className="lead">Pick a player, see the openings they choose, and import their lines to train – with each opening’s difficulty shown.</p>
        </div>
      </div>
      <h2 className="slot-title">Today’s top players · from their recent games</h2>
      <div className="master-grid">
        {MASTERS.map((m) => (
          <a key={m.handle} href={`#/masters/${m.handle}`} className="master-card2">
            <PlayerPhoto name={m.name} wiki={m.wiki} handle={m.handle} size={64} />
            <div className="mc-body">
              <div className="mc-name">
                {m.name} <span className="mc-title">{m.title}</span>
              </div>
              <div className="muted small clamp-2">{m.style}</div>
            </div>
          </a>
        ))}
      </div>
      <h2 className="slot-title legends-title">Legends of the past · their signature openings</h2>
      <div className="master-grid">
        {LEGENDS.map((l) => (
          <a key={l.id} href={`#/masters/${l.id}`} className="master-card2 legend">
            <PlayerPhoto name={l.name} wiki={l.wiki} size={64} />
            <div className="mc-body">
              <div className="mc-name">{l.name}</div>
              <div className="mc-sub">
                {l.title} · {l.years}
              </div>
              <div className="muted small clamp-2">{l.style}</div>
            </div>
          </a>
        ))}
      </div>
      <p className="muted xsmall">
        Today’s players: data from their recent public games on Chess.com (mostly blitz and bullet), downloaded when you open a profile. Legends:
        editorial summaries of their best-known openings, linked to this site’s lessons. Photos from Wikipedia / Wikimedia Commons (or Chess.com
        avatars).
      </p>
    </div>
  );
}

function LegendProfile({ legend }: { legend: Legend }) {
  const entries = allEntries();
  const groups = legend.groups.map((g) => ({
    ...g,
    entries: g.picks.map((p) => entries.find((e) => e.opening.id === p.opening && e.variation.id === p.variation)).filter((e) => !!e),
  }));
  const importAll = () => {
    const made: string[] = [];
    for (const side of ['w', 'b'] as Side[]) {
      const lines = groups
        .filter((g) => (side === 'w') === (g.slot === 'white'))
        .flatMap((g) => g.entries.map((e) => e.variation.moves.split(' ')));
      if (!lines.length) continue;
      const rep = createRepertoire(`Like ${legend.name} – ${sideName(side)}`, side);
      lines.forEach((l) => addLine(rep.id, l));
      made.push(rep.name);
    }
    toast(`Created ${made.join(' and ')}`, { action: { label: 'Train it', href: '#/train/lines' } });
  };
  const levels = groups.flatMap((g) => g.entries.map((e) => e.variation.ratings.difficulty));
  const avg = levels.reduce((a, b) => a + b, 0) / (levels.length || 1);
  return (
    <div className="page">
      <nav className="crumbs">
        <a href="#/masters">Masters</a>
        <Icon name="right" size={14} />
        <span>{legend.name}</span>
      </nav>
      <div className="legend-head">
        <PlayerPhoto name={legend.name} wiki={legend.wiki} size={112} />
        <div className="grow">
          <h1>{legend.name}</h1>
          <div className="mc-sub">
            {legend.title} · {legend.years}
          </div>
          <p className="lead">{legend.style}</p>
          <div className="row-gap wrap">
            <Button variant="primary" icon="plus" onClick={importAll}>
              Import their repertoire
            </Button>
            <span className="muted small">
              Average difficulty {avg.toFixed(1)}/5 · {levels.length} lines
            </span>
            <LinkButton variant="ghost" icon="external" href={`https://en.wikipedia.org/wiki/${legend.wiki}`} target="_blank">
              Biography
            </LinkButton>
          </div>
        </div>
      </div>
      {groups.map((g) => (
        <section key={g.slot} className="slot-block">
          <h2 className="slot-title">{SLOT_LABEL[g.slot]}</h2>
          <p className="small muted legend-note">{g.note}</p>
          <div className="entry-grid">
            {g.entries.map((e) => (
              <EntryCard key={e.opening.id + e.variation.id} e={e} />
            ))}
          </div>
        </section>
      ))}
      <p className="muted xsmall">
        An editorial summary of {legend.name.split(' ').slice(-1)[0]}’s best-known choices, not a statistical analysis of every game. Lines come
        from this site’s library ({groups.flatMap((g) => g.entries).map((e) => getOpening(e.opening.id)?.name).filter((v, i, a) => a.indexOf(v) === i).join(', ')}).
      </p>
    </div>
  );
}

function MasterProfile({ master }: { master: Master }) {
  const st = useGames([{ site: 'chesscom', user: master.handle }], 300, 1);
  const first = master.name.split(' ')[0];
  return (
    <div className="page">
      <nav className="crumbs">
        <a href="#/masters">Masters</a>
        <Icon name="right" size={14} />
        <span>{master.name}</span>
      </nav>
      <div className="page-head">
        <div className="legend-head inline">
          <PlayerPhoto name={master.name} wiki={master.wiki} handle={master.handle} size={88} />
          <div>
            <h1>
              {master.name} <Tag tone="accent">{master.title}</Tag>
            </h1>
            <p className="lead">{master.style}</p>
          </div>
        </div>
        <LinkButton variant="ghost" icon="external" href={`https://www.chess.com/member/${master.handle}`} target="_blank">
          Chess.com profile
        </LinkButton>
      </div>
      {st.status === 'loading' && (
        <div className="loading-row">
          <Spinner /> Downloading {first}’s recent games… {st.progress > 0 && `${st.progress} so far`}
        </div>
      )}
      {st.status === 'error' && (
        <div className="notice notice-warn">
          <Icon name="alert" size={16} />
          <div>{st.errors.join(' ')}</div>
        </div>
      )}
      {st.status === 'ok' && <MasterReport games={st.games} who={first} />}
    </div>
  );
}

function FirstMoves({ title, games, pick }: { title: string; games: Game[]; pick: (g: Game) => string | undefined }) {
  const counts = new Map<string, { n: number; pts: number }>();
  for (const g of games) {
    const m = pick(g);
    if (!m) continue;
    const c = counts.get(m) ?? { n: 0, pts: 0 };
    c.n++;
    c.pts += g.score;
    counts.set(m, c);
  }
  const total = [...counts.values()].reduce((a, c) => a + c.n, 0);
  const rows = [...counts.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 4);
  return (
    <div className="card tight firstmoves">
      <h3 className="h4">{title}</h3>
      {total === 0 ? (
        <p className="muted small">No games.</p>
      ) : (
        rows.map(([m, c]) => (
          <div key={m} className="fm-row">
            <span className="mono strong">{m}</span>
            <span className="fm-bar">
              <span style={{ width: `${(c.n / total) * 100}%` }} />
            </span>
            <span className="xsmall muted nowrap">
              {pctText(c.n / total)} · scores {pctText(c.pts / c.n)}
            </span>
          </div>
        ))
      )}
    </div>
  );
}

function MasterReport({ games, who }: { games: Game[]; who: string }) {
  const stats = useMemo(() => openingStats(games), [games]);
  const [side, setSide] = useState<Side>('w');
  const speeds = useMemo(() => {
    const m = new Map<string, number>();
    games.forEach((g) => m.set(g.speed, (m.get(g.speed) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [games]);
  return (
    <div className="report">
      <p className="muted small">
        {games.length} recent games ({speeds.map(([s, n]) => `${n} ${s}`).join(', ')}).
      </p>
      <div className="firstmoves-grid">
        <FirstMoves title={`${who}’s first move as White`} games={games.filter((g) => g.color === 'w')} pick={(g) => g.sans[0]} />
        <FirstMoves title="As Black vs 1.e4" games={games.filter((g) => g.color === 'b' && g.sans[0] === 'e4')} pick={(g) => g.sans[1]} />
        <FirstMoves title="As Black vs 1.d4" games={games.filter((g) => g.color === 'b' && g.sans[0] === 'd4')} pick={(g) => g.sans[1]} />
      </div>
      <section className="card">
        <div className="panel-head">
          <h2 className="h3">Most played openings</h2>
          <div className="seg seg-sm">
            {(['w', 'b'] as Side[]).map((s) => (
              <button key={s} className={side === s ? 'active' : ''} onClick={() => setSide(s)}>
                As {sideName(s)}
              </button>
            ))}
          </div>
        </div>
        <p className="muted small">Each opening shows how hard it is to learn (from our library ratings) and a link to its lesson when we have one.</p>
        <OpeningRows stats={stats.filter((s) => s.color === side).slice(0, 12)} />
      </section>
      <ImportFromGames games={games} who={who} defaultName={(s) => `${who}’s ${sideName(s)} repertoire`} />
    </div>
  );
}

