import { useEffect, useMemo, useState } from 'react';
import type { Key } from '@lichess-org/chessground/types';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { Button, EmptyState, Icon, LinkButton, Section } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sanSquares, sideAtPly, tryMove, type Side } from '../lib/chess';
import { CLASSICS, type Classic } from '../data/classics';
import { useFocusMode } from '../lib/focus';
import { playSound } from '../lib/sound';
import { replyFactor } from '../lib/settings';

/** '13.Rxd7' → ply index 24; '16...Nxb8' → 31. */
function plyOf(label: string): number {
  const m = /^(\d+)(\.\.\.|\.)/.exec(label);
  return m ? (+m[1] - 1) * 2 + (m[2] === '...' ? 1 : 0) : -1;
}
const winnerOf = (g: Classic): Side => (g.result === '1-0' ? 'w' : 'b');

const BEST_KEY = 'ot.classics.best';
function readBest(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    return {};
  }
}

export function ClassicsPage({ id }: { id?: string }) {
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
                  {g.white} – {g.black}, {g.result}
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

function ClassicPlayer({ game }: { game: Classic }) {
  const sans = useMemo(() => game.moves.split(' '), [game]);
  const N = sans.length;
  const winner = winnerOf(game);
  const notes = useMemo(() => {
    const m = new Map<number, string>();
    for (const [k, v] of Object.entries(game.notes)) m.set(plyOf(k), v);
    return m;
  }, [game]);
  const brilliant = useMemo(() => new Set((game.brilliant ?? []).map(plyOf)), [game]);
  const [mode, setMode] = useState<'replay' | 'guess'>('replay');
  const [ply, setPly] = useState(0);
  const [orientation, setOrientation] = useState<Side>(winner);
  const [auto, setAuto] = useState(false);
  // Guess the move: misses on the current move, and the score so far.
  const [tries, setTries] = useState(0);
  const [score, setScore] = useState({ first: 0, total: 0 });
  const [flash, setFlash] = useState<Record<string, string>>({});
  useFocusMode(true);

  const fen = fenAfter(sans.slice(0, ply));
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

  const step = (d: number) => {
    if (mode !== 'replay') return;
    setAuto(false);
    setPly((p) => Math.max(0, Math.min(N, p + d)));
  };
  const nextNote = () => {
    const next = [...notes.keys()].sort((a, b) => a - b).find((p) => p >= ply);
    setAuto(false);
    setPly(next === undefined ? N : next + 1);
  };
  useArrowKeys({
    prev: () => step(-1),
    next: () => step(1),
    first: () => mode === 'replay' && setPly(0),
    last: () => mode === 'replay' && setPly(N),
    flip: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
  });

  const start = (m: 'replay' | 'guess') => {
    setMode(m);
    setAuto(false);
    setPly(0);
    setTries(0);
    setScore({ first: 0, total: 0 });
  };

  const onMove = (from: string, to: string) => {
    const res = tryMove(fen, from, to);
    if (!res) return false;
    if (mode === 'replay') {
      if (ply < N && res.san === sans[ply]) {
        setPly(ply + 1);
        return true;
      }
      return false;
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
      <div className="trap-top">
        <a href="#/classics" className="link small">
          <Icon name="left" size={15} /> Classics
        </a>
        <span className="trap-top-name">{game.name}</span>
        <span className="trap-result win">{game.result}</span>
      </div>
      <div className="board-layout">
        <div className="board-col">
          <Board
            fen={fen}
            orientation={orientation}
            movable={mode === 'guess' ? (yourTurn ? winner : null) : 'both'}
            onMove={onMove}
            lastMove={lastMoveSquares(sans.slice(0, ply))}
            shapes={shapes}
            highlights={flash}
          />
          <div className="board-controls">
            <button className="icon-btn step-btn" onClick={() => step(-1)} disabled={mode === 'guess'} aria-label="Previous">
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={() => step(1)} disabled={mode === 'guess'} aria-label="Next">
              <Icon name="right" />
            </button>
            <button className="icon-btn" onClick={() => setAuto((a) => !a)} disabled={mode === 'guess' || done} aria-label={auto ? 'Pause' : 'Play to the next note'}>
              {auto ? <span className="pause-glyph">❚❚</span> : <Icon name="play" />}
            </button>
            <span className="grow" />
            <button className="icon-btn" onClick={() => mode === 'replay' && setPly(0)} disabled={mode === 'guess'} aria-label="Start">
              <Icon name="first" />
            </button>
            <button className="icon-btn" onClick={() => mode === 'replay' && setPly(N)} disabled={mode === 'guess'} aria-label="End">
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
              {game.white} – {game.black} · {game.event}, {game.year} ·{' '}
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
            {ply === 0 ? (
              <>
                <p>{game.intro}</p>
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

            {mode === 'replay' && !done && (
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

            {done && (
              <div className="complete">
                <div className="complete-head">
                  <span className="complete-icon">
                    <Icon name="check" size={18} />
                  </span>
                  <div>
                    <strong>{mode === 'guess' ? `You found ${score.first} of ${score.total} moves first time (${pc}%).` : `${game.result} – the game is over.`}</strong>
                    <div className="muted small">{game.lesson}</div>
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
                  <LinkButton href="#/classics">More games</LinkButton>
                </div>
              </div>
            )}
          </div>

          <div className="trap-folds">
            <Section id="classic-moves" title="All moves" icon="list" summary={`${Math.ceil(N / 2)} moves`}>
              <MoveList
                sans={mode === 'guess' && !done ? sans.slice(0, ply) : sans}
                ply={ply}
                onSelect={mode === 'replay' ? (p) => (setAuto(false), setPly(p)) : undefined}
                classFor={(i) => (brilliant.has(i) ? 'brill' : notes.has(i) ? 'noted' : undefined)}
              />
              <p className="muted xsmall">
                Moves with a note are underlined; the most brilliant are marked in colour.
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
            <Section id="classic-lesson" title="What to take from it" icon="bulb">
              <p className="small no-margin">{game.lesson}</p>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
