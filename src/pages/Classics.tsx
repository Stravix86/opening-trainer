import { useEffect, useMemo, useState } from 'react';
import { BoardTop, MoveStrip } from '../components/BoardTop';
import type { Key } from '@lichess-org/chessground/types';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { Button, EmptyState, Icon, LinkButton, Section } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sanSquares, sideAtPly, tryMove, type Side } from '../lib/chess';
import { CLASSICS, type Classic } from '../data/classics';
import { WC_MATCHES, type WcGame, type WcMatch } from '../data/worldChampionships';
import { playerWiki } from '../data/players';
import { PlayerPhoto } from '../components/PlayerPhoto';
import { useFocusMode } from '../lib/focus';
import { SessionBar } from '../components/SessionBar';
import { noteActivity, readResume, writeResume } from '../lib/resume';
import { formatEval, useEngine } from '../lib/engine';
import { playSound } from '../lib/sound';
import { replyFactor } from '../lib/settings';

/** '13.Rxd7' → ply index 24; '16...Nxb8' → 31. */
function plyOf(label: string): number {
  const m = /^(\d+)(\.\.\.|\.)/.exec(label);
  return m ? (+m[1] - 1) * 2 + (m[2] === '...' ? 1 : 0) : -1;
}
/** The side you play in Guess the move: the winner, or White in a draw. */
const winnerOf = (g: Classic): Side => (g.result === '0-1' ? 'b' : 'w');
const resultText = (r: string) => r.replace('1/2-1/2', '½–½');

const BEST_KEY = 'ot.classics.best';
function readBest(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    return {};
  }
}

export function ClassicsPage({ id, sub, game: gameNo }: { id?: string; sub?: string; game?: string }) {
  if (id === 'wc') return sub ? <WcMatchPage key={sub + ':' + (gameNo ?? '')} id={sub} game={gameNo} /> : <WcList />;
  const game = id ? CLASSICS.find((g) => g.id === id) : undefined;
  if (game) return <ClassicPlayer key={game.id} game={game} />;
  if (id)
    return (
      <div className="page narrow">
        <EmptyState icon="king" title="Game not found" action={<LinkButton href="#/classics">All classic games</LinkButton>} />
      </div>
    );
  return <ClassicList />;
}

function ClassicList() {
  const best = useMemo(readBest, []);
  const games = [...CLASSICS].sort((a, b) => a.year - b.year);
  return (
    <div className="page traps-page">
      <div className="page-head compact">
        <div>
          <h1>Classic games</h1>
          <p className="lead">Famous games, replayed with notes at every key moment – or play the winner’s moves yourself and see how many you find.</p>
        </div>
      </div>
      <ClassicTabs active="famous" />
      <div className="trap-list">
        {games.map((g) => {
          const sans = g.moves.split(' ');
          const key = g.brilliant?.[0] ? plyOf(g.brilliant[0]) : sans.length;
          const b = best[g.id];
          return (
            <a key={g.id} href={`#/classics/${g.id}`} className="trap-tile win">
              <div className="trap-thumb">
                <Board preview fen={fenAfter(sans.slice(0, key))} orientation={winnerOf(g)} lastMove={lastMoveSquares(sans.slice(0, key))} evalBar={false} />
              </div>
              <div className="trap-info">
                <div className="trap-meta">
                  <span className="trap-result win">{g.year}</span>
                  <span className="muted xsmall">{g.opening}</span>
                </div>
                <strong className="trap-name">{g.name}</strong>
                <span className="muted small classic-players">
                  <span className="pdot w" title="White" /> {g.white} <span className="pdot b" title="Black" /> {g.black} · {resultText(g.result)}
                </span>
                <p className="trap-sum muted small">{g.intro}</p>
              </div>
              {b !== undefined && (
                <span className="classic-best" title="Your best score in Guess the move">
                  {b}%
                </span>
              )}
            </a>
          );
        })}
      </div>
      <p className="muted xsmall">
        Moves are the historical record, replayed and checked move by move; the modern games were also checked against the Lichess masters database. The notes
        are written for this site.
      </p>
    </div>
  );
}

export interface PlayerNav {
  back: { href: string; label: string };
  prev?: string;
  next?: string;
}

export function ClassicPlayer({ game, nav }: { game: Classic; nav?: PlayerNav }) {
  const sans = useMemo(() => game.moves.split(' '), [game]);
  const N = sans.length;
  const winner = winnerOf(game);
  const notes = useMemo(() => {
    const m = new Map<number, string>();
    for (const [k, v] of Object.entries(game.notes)) m.set(plyOf(k), v);
    return m;
  }, [game]);
  const brilliant = useMemo(() => new Set((game.brilliant ?? []).map(plyOf)), [game]);
  // Keep your place in the game (move, mode and guessing score) if you leave and come back.
  type Snap = { mode: 'replay' | 'guess'; ply: number; score: { first: number; total: number } };
  const [saved] = useState(() => readResume<Snap>(`classic|${game.id}`, 14 * 86400000));
  const [mode, setMode] = useState<'replay' | 'guess'>(saved?.mode ?? 'replay');
  const [ply, setPly] = useState(saved?.ply ?? 0);
  const [orientation, setOrientation] = useState<Side>(winner);
  const [auto, setAuto] = useState(false);
  // Guess the move: misses on the current move, and the score so far.
  const [tries, setTries] = useState(0);
  const [score, setScore] = useState(saved?.score ?? { first: 0, total: 0 });
  useEffect(() => {
    if (ply === 0 && !score.total) return;
    writeResume<Snap>(`classic|${game.id}`, { mode, ply, score });
    noteActivity({ kind: 'classic', title: `${mode === 'guess' ? 'Guess the move' : 'Classic game'}: ${game.name}`, detail: `Move ${Math.ceil(ply / 2) || 1}`, href: location.hash });
  }, [mode, ply, score, game]);
  const [flash, setFlash] = useState<Record<string, string>>({});
  // Replay: your own moves tried from the current position ("what if…?").
  const [alt, setAlt] = useState<string[]>([]);
  useFocusMode(true);

  const cur = useMemo(() => [...sans.slice(0, ply), ...alt], [sans, ply, alt]);
  const fen = fenAfter(cur);
  const exploring = alt.length > 0;
  const eng = useEngine(exploring ? fen : null, exploring);
  const best = eng.fen === fen ? eng.lines[0] : undefined;
  const guessing = mode === 'guess' && ply < N;
  const yourTurn = guessing && sideAtPly(ply) === winner;
  const done = ply === N;

  // Replay: ▶ plays on and stops at the next note so you can read it.
  useEffect(() => {
    if (!auto || mode !== 'replay') return;
    if (ply >= N) return setAuto(false);
    const t = setTimeout(() => {
      setPly(ply + 1);
      playSound(sans[ply].includes('x') ? 'capture' : 'move');
      if (notes.has(ply)) setAuto(false);
    }, 900 * replyFactor());
    return () => clearTimeout(t);
  }, [auto, mode, ply, N, notes, sans]);

  // Guess: the loser's moves are played for you.
  useEffect(() => {
    if (!guessing || yourTurn) return;
    const t = setTimeout(() => setPly((p) => p + 1), (notes.has(ply - 1) ? 1600 : 700) * replyFactor());
    return () => clearTimeout(t);
  }, [guessing, yourTurn, ply, notes]);

  useEffect(() => {
    if (!Object.keys(flash).length) return;
    const t = setTimeout(() => setFlash({}), 700);
    return () => clearTimeout(t);
  }, [flash]);

  useEffect(() => {
    if (mode !== 'guess' || ply !== N || !score.total) return;
    playSound('solved');
    const pc = Math.round((score.first / score.total) * 100);
    const best = readBest();
    if ((best[game.id] ?? -1) < pc) localStorage.setItem(BEST_KEY, JSON.stringify({ ...best, [game.id]: pc }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ply]);

  const goTo = (p: number) => {
    setAuto(false);
    setAlt([]);
    setPly(Math.max(0, Math.min(N, p)));
  };
  const step = (d: number) => {
    if (mode !== 'replay') return;
    if (exploring) {
      if (d < 0) setAlt((a) => a.slice(0, -1));
      return;
    }
    goTo(ply + d);
  };
  const nextNote = () => {
    const next = [...notes.keys()].sort((a, b) => a - b).find((p) => p >= ply);
    goTo(next === undefined ? N : next + 1);
  };
  const playAlt = (san: string) => {
    setAuto(false);
    setAlt((a) => [...a, san]);
    playSound(san.includes('x') ? 'capture' : 'move');
  };
  useArrowKeys({
    prev: () => step(-1),
    next: () => step(1),
    first: () => mode === 'replay' && goTo(0),
    last: () => mode === 'replay' && goTo(N),
    flip: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
  });

  const start = (m: 'replay' | 'guess') => {
    setMode(m);
    setAuto(false);
    setAlt([]);
    setPly(0);
    setTries(0);
    setScore({ first: 0, total: 0 });
  };

  const onMove = (from: string, to: string) => {
    const res = tryMove(fen, from, to);
    if (!res) return false;
    if (mode === 'replay') {
      // The game move continues the game; anything else starts (or extends) your own line.
      if (!exploring && ply < N && res.san === sans[ply]) setPly(ply + 1);
      else playAlt(res.san);
      return true;
    }
    if (!yourTurn) return false;
    if (res.san === sans[ply]) {
      setFlash({ [to]: 'hl-good' });
      playSound('correct');
      setScore((s) => ({ first: s.first + (tries === 0 ? 1 : 0), total: s.total + 1 }));
      setTries(0);
      setPly(ply + 1);
      return true;
    }
    setFlash({ [to]: 'hl-bad' });
    playSound('wrong');
    setTries((t) => t + 1);
    return false;
  };
  const reveal = () => {
    setScore((s) => ({ first: s.first, total: s.total + 1 }));
    setTries(0);
    setPly(ply + 1);
  };

  const shapes = (() => {
    if (!yourTurn || tries < 2) return [];
    const sq = sanSquares(fen, sans[ply]);
    return sq ? [{ orig: sq[0] as Key, brush: 'paleBlue' }] : [];
  })();

  const last = ply - 1;
  const note = last >= 0 ? notes.get(last) : undefined;
  const upcoming = [...notes.keys()].sort((a, b) => a - b).find((p) => p >= ply);
  const pc = score.total ? Math.round((score.first / score.total) * 100) : 0;

  return (
    <div className="page lesson-page trap-page classic-page">
      <SessionBar title={game.name} detail={`${mode === 'guess' ? `Guess the move · ${score.first}/${score.total}` : 'Replay'} · move ${Math.ceil(ply / 2) || 1} of ${Math.ceil(N / 2)}`} progress={ply / N} endHref={nav?.back.href ?? '#/classics'}>
        {nav && (
          <span className="classic-nav">
            <a href={nav.prev ?? undefined} className={`icon-btn ${nav.prev ? '' : 'disabled'}`} aria-label="Previous game">
              <Icon name="left" size={15} />
            </a>
            <a href={nav.next ?? undefined} className={`icon-btn ${nav.next ? '' : 'disabled'}`} aria-label="Next game">
              <Icon name="right" size={15} />
            </a>
          </span>
        )}
        <span className="trap-result win">{resultText(game.result)}</span>
      </SessionBar>
      <div className="board-layout">
        <div className="board-col">
          <BoardTop>
            <MoveStrip
              sans={mode === 'guess' && !done ? sans.slice(0, ply) : sans}
              ply={ply}
              onSelect={mode === 'replay' ? goTo : undefined}
              classFor={(i) => (brilliant.has(i) ? 'brill' : notes.has(i) ? 'noted' : undefined)}
            />
          </BoardTop>
          <PlayerBar game={game} side={orientation === 'w' ? 'b' : 'w'} toMove={(!done || exploring) && sideAtPly(cur.length) === (orientation === 'w' ? 'b' : 'w')} />
          <Board
            fen={fen}
            orientation={orientation}
            movable={mode === 'guess' ? (yourTurn ? winner : null) : 'both'}
            onMove={onMove}
            lastMove={lastMoveSquares(cur)}
            shapes={shapes}
            highlights={flash}
          />
          <PlayerBar game={game} side={orientation} toMove={(!done || exploring) && sideAtPly(cur.length) === orientation} />
          <div className="board-controls">
            <button className="icon-btn step-btn" onClick={() => step(-1)} disabled={mode === 'guess'} aria-label="Previous">
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={() => step(1)} disabled={mode === 'guess'} aria-label="Next">
              <Icon name="right" />
            </button>
            <button className="icon-btn" onClick={() => setAuto((a) => !a)} disabled={mode === 'guess' || done || exploring} aria-label={auto ? 'Pause' : 'Play to the next note'}>
              {auto ? <span className="pause-glyph">❚❚</span> : <Icon name="play" />}
            </button>
            <span className="grow" />
            <button className="icon-btn jump-btn jump-first" onClick={() => mode === 'replay' && goTo(0)} disabled={mode === 'guess'} aria-label="Start">
              <Icon name="first" />
            </button>
            <button className="icon-btn jump-btn jump-last" onClick={() => mode === 'replay' && goTo(N)} disabled={mode === 'guess'} aria-label="End">
              <Icon name="last" />
            </button>
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board">
              <Icon name="flip" />
            </button>
          </div>
        </div>
        <div className="side-col">
          <div className="lesson-head trap-head">
            <h1 className="h3">{game.name}</h1>
            <p className="muted small">
              <span className="pdot w" title="White" /> {game.white} – <span className="pdot b" title="Black" /> {game.black} · {game.event}, {game.year} ·{' '}
              {game.openingId ? <a href={`#/opening/${game.openingId}`}>{game.opening}</a> : game.opening}
            </p>
          </div>

          <div className="seg trap-modes">
            <button className={mode === 'replay' ? 'active' : ''} onClick={() => start('replay')}>
              <Icon name="eye" size={15} /> Replay with notes
            </button>
            <button className={mode === 'guess' ? 'active' : ''} onClick={() => start('guess')}>
              <Icon name="target" size={15} /> Guess the move
            </button>
          </div>

          <div className="lesson-card">
            {exploring ? (
              <div className="explain classic-alt">
                <div className="explain-move">
                  <Icon name="bulb" size={15} /> Your idea after {ply === 0 ? 'the start' : formatLine([sans[ply - 1]], ply - 1)}
                </div>
                <p className="mono classic-alt-line">{formatLine(alt, ply)}</p>
                <p className="muted small">
                  {eng.status === 'error'
                    ? 'The engine could not start.'
                    : best
                      ? <>Engine: <strong className="mono">{formatEval(best)}</strong>{best.pv.length > 0 && <> · best reply <strong className="mono">{best.pv[0]}</strong></>}</>
                      : 'Engine thinking…'}
                  {ply < N && <> · the game went {formatLine([sans[ply]], ply)}</>}
                </p>
                <div className="btn-row classic-row">
                  <Button size="sm" icon="right" disabled={!best?.pv.length} onClick={() => best?.pv[0] && playAlt(best.pv[0])}>
                    Engine reply
                  </Button>
                  <Button size="sm" variant="ghost" icon="left" onClick={() => setAlt((a) => a.slice(0, -1))}>
                    Take back
                  </Button>
                  <Button size="sm" variant="ghost" icon="retry" onClick={() => setAlt([])}>
                    Back to the game
                  </Button>
                </div>
              </div>
            ) : ply === 0 ? (
              <>
                <p>{game.intro}</p>
                {mode === 'replay' && <p className="muted xsmall">Tip: move any piece on the board to try your own idea and see how the engine answers.</p>}
                {mode === 'guess' && (
                  <p className="muted small">
                    You play {winner === 'w' ? 'White' : 'Black'} – {winner === 'w' ? game.white : game.black}. Find each move; the other side is played for you.
                  </p>
                )}
              </>
            ) : (
              <div className="explain">
                <div className="explain-move">
                  <span className={`dot side-${sideAtPly(last)}`} />
                  {formatLine([sans[last]], last)}
                  {brilliant.has(last) && <span className="tag classic-brill">!!</span>}
                </div>
                {note ? <p>{note}</p> : mode === 'replay' && !done && upcoming !== undefined && <p className="muted small">Next note at move {Math.floor(upcoming / 2) + 1}.</p>}
              </div>
            )}

            {mode === 'replay' && !done && !exploring && (
              <div className="btn-row classic-row">
                <Button size="sm" icon="right" onClick={nextNote}>
                  {upcoming === undefined ? 'To the end' : ply === 0 ? 'First key moment' : 'Next key moment'}
                </Button>
              </div>
            )}

            {guessing && (
              <div className="prompt">
                {yourTurn ? (
                  <>
                    <span>
                      <strong>Your move.</strong>{' '}
                      <span className="muted">
                        {tries === 0 ? `What did ${winner === 'w' ? game.white : game.black} play?` : tries === 1 ? 'Not that one – try again.' : 'Hint: the blue circle shows the piece.'}
                      </span>
                    </span>
                    <Button size="sm" onClick={reveal}>
                      Show move
                    </Button>
                  </>
                ) : (
                  <span className="muted">
                    <span className="typing" /> {winner === 'w' ? game.black : game.white} replies…
                  </span>
                )}
                {score.total > 0 && (
                  <span className="muted xsmall classic-score">
                    Found first try: {score.first}/{score.total}
                  </span>
                )}
              </div>
            )}

            {done && !exploring && (
              <div className="complete">
                <div className="complete-head">
                  <span className="complete-icon">
                    <Icon name="check" size={18} />
                  </span>
                  <div>
                    <strong>{mode === 'guess' ? `You found ${score.first} of ${score.total} moves first time (${pc}%).` : `${resultText(game.result)} – the game is over.`}</strong>
                    {game.lesson && <div className="muted small">{game.lesson}</div>}
                  </div>
                </div>
                <div className="btn-row">
                  {mode === 'replay' ? (
                    <Button variant="primary" icon="target" onClick={() => start('guess')}>
                      Now guess the moves
                    </Button>
                  ) : (
                    <Button variant="primary" icon="retry" onClick={() => start('guess')}>
                      Try again
                    </Button>
                  )}
                  {nav?.next ? (
                    <LinkButton href={nav.next} iconRight="right">
                      Next game
                    </LinkButton>
                  ) : (
                    <LinkButton href={nav?.back.href ?? '#/classics'}>{nav ? nav.back.label : 'More games'}</LinkButton>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="trap-folds">
            <Section
              id="classic-moves"
              title={<><span className="hide-phone">All moves</span><span className="phone-only">Notes and source</span></>}
              icon="list"
              summary={<span className="hide-phone">{Math.ceil(N / 2)} moves</span>}
            >
              <MoveList
                className="hide-phone"
                sans={mode === 'guess' && !done ? sans.slice(0, ply) : sans}
                ply={ply}
                onSelect={mode === 'replay' ? goTo : undefined}
                classFor={(i) => (brilliant.has(i) ? 'brill' : notes.has(i) ? 'noted' : undefined)}
              />
              <p className="muted xsmall">
                {notes.size > 0 && 'Moves with a note are underlined; the most brilliant are marked in colour.'}
                {game.wiki && (
                  <>
                    {' '}
                    More about this game on{' '}
                    <a href={`https://en.wikipedia.org/wiki/${game.wiki}`} target="_blank" rel="noreferrer">
                      Wikipedia
                    </a>
                    .
                  </>
                )}
              </p>
            </Section>
            {game.lesson && (
              <Section id="classic-lesson" title="What to take from it" icon="bulb">
                <p className="small no-margin">{game.lesson}</p>
              </Section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ClassicTabs({ active }: { active: 'famous' | 'wc' }) {
  return (
    <div className="seg classic-tabs" role="tablist">
      <a href="#/classics" className={active === 'famous' ? 'active' : ''} role="tab" aria-selected={active === 'famous'}>
        Famous games <span className="seg-n">{CLASSICS.length}</span>
      </a>
      <a href="#/classics/wc" className={active === 'wc' ? 'active' : ''} role="tab" aria-selected={active === 'wc'}>
        Title matches <span className="seg-n">{WC_MATCHES.length}</span>
      </a>
    </div>
  );
}

/* ---------------- World Championships ---------------- */

const ERAS: { title: string; from: number; to: number }[] = [
  { title: 'The first champions', from: 1886, to: 1946 },
  { title: 'The Soviet era and Fischer', from: 1947, to: 1974 },
  { title: 'Karpov and Kasparov', from: 1975, to: 1999 },
  { title: 'The modern era', from: 2000, to: 2100 },
];
const yearOf = (m: WcMatch) => parseInt(m.year, 10);
/** 'Carlsen, Magnus' → 'Magnus Carlsen'. */
// Chinese names keep the family name first.
const FAMILY_FIRST = new Set(['Ding']);
const nameOf = (n: string) => (!n.includes(', ') ? n : FAMILY_FIRST.has(n.split(', ')[0]) ? n.replace(', ', ' ') : n.split(', ').reverse().join(' '));
const lastName = (n: string) => (n.includes(', ') ? n.split(', ')[0] : n.split(' ').slice(-1)[0] === 'D' ? n : n.split(' ').slice(-1)[0]);
const points = (res: string, white: boolean) => (res === '1-0' ? (white ? 1 : 0) : res === '0-1' ? (white ? 0 : 1) : res === '1/2-1/2' ? 0.5 : 0);
const fmt = (x: number) => (x % 1 ? `${Math.floor(x) || ''}½` : String(x));

function WcList() {
  const total = WC_MATCHES.reduce((a, m) => a + m.n, 0);
  return (
    <div className="page traps-page">
      <div className="page-head compact">
        <div>
          <h1>Classic games</h1>
          <p className="lead">
            Every World Championship match from 1886 to today – {total.toLocaleString()} games. Replay any of them, or guess the champion’s moves.
          </p>
        </div>
      </div>
      <ClassicTabs active="wc" />
      {ERAS.map((era) => (
        <section key={era.title} className="wc-era">
          <h2 className="h4">{era.title}</h2>
          <div className="wc-list">
            {WC_MATCHES.filter((m) => yearOf(m) >= era.from && yearOf(m) <= era.to).map((m) => (
              <a key={m.id} href={`#/classics/wc/${m.id}`} className="wc-row">
                <span className="wc-year">{m.year}</span>
                <span className="wc-main">
                  <strong>{m.title}</strong>
                  <span className="muted xsmall">
                    {m.place} · {m.n} games
                    <span className="wc-champ-inline">
                      {' · '}
                      <Icon name="crown" size={11} /> {m.champion}
                    </span>
                  </span>
                </span>
                <span className="wc-champ" title="Champion after the match">
                  <Icon name="crown" size={13} /> {m.champion}
                </span>
              </a>
            ))}
          </div>
        </section>
      ))}
      <p className="muted xsmall">
        Game scores from the Lichess{' '}
        <a href="https://lichess.org/page/world-championships" target="_blank" rel="noreferrer">
          World Championships
        </a>{' '}
        studies and the official Lichess broadcasts (2021–2024). The match notes are written for this site.
      </p>
    </div>
  );
}

const wcCache = new Map<string, WcGame[]>();
function useWcGames(id: string): WcGame[] | null | 'error' {
  const [games, setGames] = useState<WcGame[] | null | 'error'>(() => wcCache.get(id) ?? null);
  useEffect(() => {
    if (wcCache.has(id)) return;
    let live = true;
    fetch(`${import.meta.env.BASE_URL}wc/${id}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((g: WcGame[]) => {
        wcCache.set(id, g);
        if (live) setGames(g);
      })
      .catch(() => live && setGames('error'));
    return () => {
      live = false;
    };
  }, [id]);
  return games;
}

function WcMatchPage({ id, game }: { id: string; game?: string }) {
  const match = WC_MATCHES.find((m) => m.id === id);
  const games = useWcGames(id);
  if (!match)
    return (
      <div className="page narrow">
        <EmptyState icon="crown" title="Match not found" action={<LinkButton href="#/classics/wc">All World Championships</LinkButton>} />
      </div>
    );
  if (games === 'error')
    return (
      <div className="page narrow">
        <EmptyState icon="alert" title="Couldn’t load the games" action={<LinkButton href="#/classics/wc">Back</LinkButton>}>
          Check your connection and try again.
        </EmptyState>
      </div>
    );
  if (!games) return <div className="page narrow muted">Loading the {match.year} match…</div>;
  if (game) return <WcGameView match={match} games={games} index={Number(game) - 1} />;
  return <WcMatchOverview match={match} games={games} />;
}

function WcMatchOverview({ match, games }: { match: WcMatch; games: WcGame[] }) {
  const tiebreakFrom = games.findIndex((g) => g.tb);
  const players = match.tournament ? [] : [games[0].w, games[0].b];
  // Running score through the classical games, then the tie-break.
  const score = (list: WcGame[]) => {
    const s: Record<string, number> = {};
    for (const g of list) {
      s[g.w] = (s[g.w] ?? 0) + points(g.res, true);
      s[g.b] = (s[g.b] ?? 0) + points(g.res, false);
    }
    return s;
  };
  const classical = games.filter((g) => !g.tb);
  const main = score(classical);
  const tb = tiebreakFrom >= 0 ? score(games.filter((g) => g.tb)) : null;
  const standings = Object.entries(main).sort((a, b) => b[1] - a[1]);
  const annotated = new Map(CLASSICS.map((c) => [c.moves, c.id]));
  let running: Record<string, number> = {};

  return (
    <div className="page traps-page wc-match">
      <div className="trap-top">
        <a href="#/classics/wc" className="link small">
          <Icon name="left" size={15} /> World Championships
        </a>
      </div>
      <section className="card wc-head">
        <span className="kicker">
          {match.tournament ? 'World Championship tournament' : 'World Championship match'} · {match.year} · {match.place}
        </span>
        <h1 className="h3">{match.title}</h1>
        <p className="small">{match.note}</p>
        {match.tournament ? (
          <ol className="wc-standings small">
            {standings.map(([p, s]) => (
              <li key={p}>
                <span>{nameOf(p)}</span> <strong className="mono">{fmt(s)}</strong>
              </li>
            ))}
          </ol>
        ) : (
          <div className="wc-score">
            {players.map((p) => (
              <span key={p} className={nameOf(p).includes(match.champion.split(' ')[0]) || p.includes(match.champion) ? 'champ' : ''}>
                <PlayerPhoto name={nameOf(p)} wiki={playerWiki(nameOf(p))} size={36} />
                <span className="small">{nameOf(p)}</span>
                <strong className="mono">{fmt(main[p] ?? 0)}</strong>
              </span>
            ))}
            {tb && (
              <span className="muted xsmall wc-tb">
                Tie-break: {players.map((p) => `${lastName(p)} ${fmt(tb[p] ?? 0)}`).join(' – ')}
              </span>
            )}
          </div>
        )}
        <span className="wc-champ big">
          <Icon name="crown" size={14} /> Champion: {match.champion}
        </span>
      </section>

      <div className="wc-games">
        {games.map((g, i) => {
          if (i === tiebreakFrom) running = {};
          running = { ...running, [g.w]: (running[g.w] ?? 0) + points(g.res, true), [g.b]: (running[g.b] ?? 0) + points(g.res, false) };
          const plies = g.m ? g.m.split(' ').length : 0;
          const noteId = annotated.get(g.m);
          return (
            <div key={i}>
              {i === tiebreakFrom && <h3 className="h5 wc-tb-title">Tie-break games</h3>}
              <a href={plies ? `#/classics/wc/${match.id}/${i + 1}` : undefined} className={`wc-game ${plies ? '' : 'forfeit'}`}>
                <span className="wc-round mono">{match.tournament ? `R${g.r}` : g.r}</span>
                <span className="wc-players">
                  <span className="pdot w" title="White" />
                  <span className={g.res === '1-0' ? 'won' : ''}>{lastName(g.w)}</span>
                  <span className="muted"> – </span>
                  <span className="pdot b" title="Black" />
                  <span className={g.res === '0-1' ? 'won' : ''}>{lastName(g.b)}</span>
                  {noteId && <span className="tag classic-brill">notes</span>}
                </span>
                <span className="wc-res mono">{resultText(g.res)}</span>
                <span className="wc-op muted xsmall">{plies ? `${g.eco ?? ''} ${g.op ?? ''} · ${Math.ceil(plies / 2)} moves` : 'Forfeit – not played'}</span>
                {!match.tournament && (
                  <span className="wc-run muted xsmall mono">
                    {players.map((p) => fmt(running[p] ?? 0)).join('–')}
                  </span>
                )}
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WcGameView({ match, games, index }: { match: WcMatch; games: WcGame[]; index: number }) {
  const g = games[index];
  const playable = (i: number) => i >= 0 && i < games.length && !!games[i].m;
  const find = (from: number, d: number) => {
    for (let i = from + d; i >= 0 && i < games.length; i += d) if (playable(i)) return i;
    return -1;
  };
  if (!g || !g.m)
    return (
      <div className="page narrow">
        <EmptyState icon="flag" title={g ? 'This game was never played (forfeit)' : 'Game not found'} action={<LinkButton href={`#/classics/wc/${match.id}`}>Back to the match</LinkButton>} />
      </div>
    );
  const annotated = CLASSICS.find((c) => c.moves === g.m);
  const label = match.tournament ? `round ${g.r}` : `game ${g.r}${g.tb ? ' (tie-break)' : ''}`;
  const classic: Classic = {
    id: `wc-${match.id}-${index + 1}`,
    name: `${match.year} · ${label[0].toUpperCase()}${label.slice(1)}`,
    white: nameOf(g.w),
    black: nameOf(g.b),
    event: `World Championship, ${match.place}`,
    year: yearOf(match),
    result: g.res,
    opening: g.op ?? '',
    tags: [],
    moves: g.m,
    intro: annotated ? annotated.intro : `${nameOf(g.w)} – ${nameOf(g.b)}, ${label} of the ${match.year} ${match.tournament ? 'title tournament' : 'match'}${g.eco ? ` (${g.eco})` : ''}. ${match.note}`,
    notes: annotated?.notes ?? {},
    brilliant: annotated?.brilliant,
    lesson: annotated?.lesson,
  };
  const prev = find(index, -1);
  const next = find(index, 1);
  return (
    <ClassicPlayer
      game={classic}
      nav={{
        back: { href: `#/classics/wc/${match.id}`, label: match.year },
        prev: prev >= 0 ? `#/classics/wc/${match.id}/${prev + 1}` : undefined,
        next: next >= 0 ? `#/classics/wc/${match.id}/${next + 1}` : undefined,
      }}
    />
  );
}

/** Name, photo and colour of the player sitting on one side of the board. */
function PlayerBar({ game, side, toMove }: { game: Classic; side: Side; toMove: boolean }) {
  const name = side === 'w' ? game.white : game.black;
  const r = game.result;
  const outcome = r === '1/2-1/2' ? '½' : (r === '1-0') === (side === 'w') ? '1' : r === '1-0' || r === '0-1' ? '0' : '';
  return (
    <div className={`player-bar ${toMove ? 'to-move' : ''}`}>
      <PlayerPhoto name={name} wiki={playerWiki(name)} size={28} />
      <span className={`pdot ${side}`} />
      <span className="player-bar-name">{name}</span>
      <span className="muted xsmall">{side === 'w' ? 'White' : 'Black'}</span>
      {outcome && <span className="player-bar-score mono">{outcome}</span>}
    </div>
  );
}
