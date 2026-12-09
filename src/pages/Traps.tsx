import { useEffect, useMemo, useState } from 'react';
import type { Key } from '@lichess-org/chessground/types';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { AddToRepertoireDialog } from '../components/AddToRepertoire';
import { Button, EmptyState, Icon, LinkButton, SideBadge, Tag } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sanSquares, sideAtPly, sideName, tryMove, type Side } from '../lib/chess';
import { TRAPS, type Trap } from '../data/traps';

export function TrapsPage({ id }: { id?: string }) {
  const trap = id ? TRAPS.find((t) => t.id === id) : undefined;
  if (id && trap) return <TrapPlayer key={trap.id} trap={trap} />;
  if (id)
    return (
      <div className="page narrow">
        <EmptyState icon="alert" title="Trap not found" action={<LinkButton href="#/traps">All traps</LinkButton>} />
      </div>
    );
  return <TrapList />;
}

function TrapList() {
  const [side, setSide] = useState<'all' | Side>('all');
  const list = TRAPS.filter((t) => side === 'all' || t.trapper === side);
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Opening traps</h1>
          <p className="lead">Famous traps to spring on opponents – and to avoid yourself. Watch each one, then play it from memory.</p>
        </div>
        <div className="seg">
          {(
            [
              ['all', 'All'],
              ['w', 'For White'],
              ['b', 'For Black'],
            ] as ['all' | Side, string][]
          ).map(([v, l]) => (
            <button key={v} className={side === v ? 'active' : ''} onClick={() => setSide(v)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="grid cols-4 trap-grid">
        {list.map((t) => {
          const sans = t.moves.split(' ');
          return (
            <a key={t.id} href={`#/traps/${t.id}`} className="card card-link trap-card">
              <div className="trap-board">
                <Board preview fen={fenAfter(sans)} orientation={t.trapper} lastMove={lastMoveSquares(sans)} />
              </div>
              <div className="row-gap">
                <SideBadge side={t.trapper} />
                <Tag tone={t.result === 'Checkmate' ? 'warn' : 'accent'}>{t.result}</Tag>
              </div>
              <strong>{t.name}</strong>
              <span className="muted small">{t.opening}</span>
              <p className="muted small clamp-2">{t.summary}</p>
            </a>
          );
        })}
      </div>
      <p className="muted xsmall">
        Traps work against unprepared opponents. Several of these openings are objectively dubious – the notes say how the victim should play
        instead.
      </p>
    </div>
  );
}

function TrapPlayer({ trap }: { trap: Trap }) {
  const sans = useMemo(() => trap.moves.split(' '), [trap]);
  const N = sans.length;
  // learn = you play the moves along guiding arrows (default); watch = step through; play = from memory.
  const [mode, setMode] = useState<'learn' | 'watch' | 'play'>('learn');
  const [ply, setPly] = useState(0);
  const [orientation, setOrientation] = useState<Side>(trap.trapper);
  const [hint, setHint] = useState(0);
  const [misses, setMisses] = useState(0);
  const [flash, setFlash] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);

  const fen = fenAfter(sans.slice(0, ply));
  const interactive = mode === 'learn' || mode === 'play';
  const userTurn = interactive && ply < N && sideAtPly(ply) === trap.trapper;
  const done = ply === N;

  // Auto-play the victim's moves. When learning, leave time to read the note on your move.
  useEffect(() => {
    if (!interactive || ply >= N || sideAtPly(ply) === trap.trapper) return;
    const readNote = mode === 'learn' && ply > 0 && trap.notes[ply - 1];
    const t = setTimeout(() => setPly((p) => p + 1), ply === 0 ? 500 : readNote ? 1800 : mode === 'learn' ? 900 : 650);
    return () => clearTimeout(t);
  }, [interactive, mode, ply, N, trap]);

  useEffect(() => {
    if (!Object.keys(flash).length) return;
    const t = setTimeout(() => setFlash({}), 700);
    return () => clearTimeout(t);
  }, [flash]);

  const step = (d: number) => mode === 'watch' && setPly((p) => Math.max(0, Math.min(N, p + d)));
  useArrowKeys({
    prev: () => step(-1),
    next: () => step(1),
    first: () => mode === 'watch' && setPly(0),
    last: () => mode === 'watch' && setPly(N),
    flip: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
  });

  const onMove = (from: string, to: string) => {
    const res = tryMove(fen, from, to);
    if (!res) return false;
    if (mode === 'watch') {
      if (ply < N && res.san === sans[ply]) {
        setPly(ply + 1);
        return true;
      }
      return false;
    }
    if (!userTurn) return false;
    if (res.san === sans[ply]) {
      setFlash({ [to]: 'hl-good' });
      setHint(0);
      setPly(ply + 1);
      return true;
    }
    setFlash({ [to]: 'hl-bad' });
    if (mode === 'learn') return false;
    setMisses((m) => m + 1);
    setHint((h) => Math.min(2, h + 1));
    return false;
  };

  const start = (m: 'learn' | 'watch' | 'play') => {
    setMode(m);
    setPly(0);
    setHint(0);
    setMisses(0);
  };
  const startPlay = () => start('play');

  const shapes = (() => {
    if (mode === 'watch' && ply < N) {
      const sq = sanSquares(fen, sans[ply]);
      if (sq) return [{ orig: sq[0] as Key, dest: sq[1] as Key, brush: ply === trap.mistake ? 'red' : 'paleBlue' }];
    }
    if (userTurn && mode === 'learn') {
      const sq = sanSquares(fen, sans[ply]);
      if (sq) return [{ orig: sq[0] as Key, dest: sq[1] as Key, brush: 'paleBlue' }];
    }
    if (userTurn && hint > 0) {
      const sq = sanSquares(fen, sans[ply]);
      if (sq) return hint >= 2 ? [{ orig: sq[0] as Key, dest: sq[1] as Key, brush: 'paleBlue' }] : [{ orig: sq[0] as Key, brush: 'paleBlue' }];
    }
    return [];
  })();

  const lastPly = ply - 1;
  const note = lastPly >= 0 ? trap.notes[lastPly] : undefined;
  const isMistake = lastPly === trap.mistake;

  return (
    <div className="page lesson-page">
      <nav className="crumbs">
        <a href="#/traps">Traps</a>
        <Icon name="right" size={14} />
        <span>{trap.name}</span>
      </nav>
      <div className="board-layout">
        <div className="board-col">
          <Board
            fen={fen}
            orientation={orientation}
            movable={interactive ? (userTurn ? trap.trapper : null) : 'both'}
            onMove={onMove}
            lastMove={lastMoveSquares(sans.slice(0, ply))}
            shapes={shapes}
            highlights={flash}
          />
          <div className="board-controls">
            <button className="icon-btn step-btn" onClick={() => step(-1)} disabled={interactive} aria-label="Previous">
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={() => step(1)} disabled={interactive} aria-label="Next">
              <Icon name="right" />
            </button>
            <span className="grow" />
            <button className="icon-btn" onClick={() => mode === 'watch' && setPly(0)} disabled={interactive} aria-label="Start">
              <Icon name="first" />
            </button>
            <button className="icon-btn" onClick={() => mode === 'watch' && setPly(N)} disabled={interactive} aria-label="End">
              <Icon name="last" />
            </button>
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board">
              <Icon name="flip" />
            </button>
          </div>
        </div>
        <div className="side-col">
          <div className="lesson-head">
            <div className="row-gap wrap">
              <SideBadge side={trap.trapper} />
              <Tag tone="muted">{trap.level}</Tag>
              <Tag tone={trap.result === 'Checkmate' ? 'warn' : 'accent'}>{trap.result}</Tag>
            </div>
            <h1 className="h2">{trap.name}</h1>
            <p className="muted small">
              {trap.opening}
              {trap.openingId && (
                <>
                  {' · '}
                  <a href={`#/opening/${trap.openingId}`}>open in the library</a>
                </>
              )}
            </p>
          </div>

          <div className="seg">
            <button className={mode === 'learn' ? 'active' : ''} onClick={() => start('learn')}>
              <Icon name="bulb" size={15} /> Learn
            </button>
            <button className={mode === 'watch' ? 'active' : ''} onClick={() => setMode('watch')}>
              <Icon name="eye" size={15} /> Watch
            </button>
            <button className={mode === 'play' ? 'active' : ''} onClick={startPlay}>
              <Icon name="target" size={15} /> From memory
            </button>
          </div>

          <div className="lesson-card">
            {ply === 0 ? (
              <p>{trap.summary}</p>
            ) : (
              <div className="explain">
                <div className="explain-move">
                  <span className={`dot side-${sideAtPly(lastPly)}`} />
                  {formatLine([sans[lastPly]], lastPly)}
                  {isMistake && <span className="tag tag-warn">the mistake</span>}
                </div>
                {note && <p>{note}</p>}
              </div>
            )}
            {mode === 'watch' && !done && <p className="muted small">Press → or play the move shown by the arrow. The red arrow marks the mistake.</p>}
            {mode === 'learn' && !done && (
              <div className="prompt">
                {userTurn ? (
                  <span>
                    <strong>Your move:</strong> play <span className="mono strong">{sans[ply]}</span>{' '}
                    <span className="muted">along the blue arrow, as {sideName(trap.trapper)}.</span>
                  </span>
                ) : (
                  <span className="muted">
                    <span className="typing" /> Your opponent is replying…
                  </span>
                )}
              </div>
            )}
            {mode === 'play' && !done && (
              <div className="prompt">
                {userTurn ? (
                  <>
                    <strong>What do you play here?</strong>
                    <Button size="sm" icon="bulb" onClick={() => setHint((h) => Math.min(2, h + 1))} disabled={hint >= 2}>
                      {hint === 0 ? 'Hint' : 'Show move'}
                    </Button>
                  </>
                ) : (
                  <span className="muted">
                    <span className="typing" /> Your opponent is thinking…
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
                    <strong>
                      {mode === 'play'
                        ? misses
                          ? `Trap sprung – with ${misses} slip${misses > 1 ? 's' : ''}.`
                          : 'Trap sprung, perfectly!'
                        : mode === 'learn'
                          ? `Trap sprung – ${trap.result.toLowerCase()}!`
                          : `${trap.result}.`}
                    </strong>
                    <div className="muted small">
                      {mode === 'play'
                        ? 'Play it again until it’s automatic, or add it to your repertoire.'
                        : mode === 'learn'
                          ? 'Now play it again from memory – no arrows.'
                          : 'Now play it yourself.'}
                    </div>
                  </div>
                </div>
                <div className="btn-row">
                  {mode === 'watch' ? (
                    <Button variant="primary" icon="bulb" onClick={() => start('learn')}>
                      Play it with arrows
                    </Button>
                  ) : (
                    <Button variant="primary" icon="target" onClick={startPlay}>
                      {mode === 'play' ? 'Play again' : 'Play it from memory'}
                    </Button>
                  )}
                  <Button icon="plus" onClick={() => setAdding(true)}>
                    Add to repertoire
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="card tight">
            <h3 className="h4">
              <Icon name="alert" size={16} /> How to avoid it
            </h3>
            <p className="small">{trap.avoid}</p>
          </div>

          <div className="card tight">
            <h3 className="h4">Moves</h3>
            <MoveList
              sans={interactive && !done ? sans.slice(0, ply) : sans}
              ply={ply}
              onSelect={mode === 'watch' ? setPly : undefined}
              classFor={(i) => (i === trap.mistake && (mode === 'watch' || done) ? 'mistake' : undefined)}
            />
            <p className="muted xsmall">
              Source: <a href={`https://en.wikipedia.org/wiki/${trap.source}`} target="_blank" rel="noreferrer">Wikipedia</a>. Lines replayed
              and checked move by move.
            </p>
          </div>
        </div>
      </div>
      {adding && <AddToRepertoireDialog line={sans} side={trap.trapper} suggestedName={`Traps for ${sideName(trap.trapper)}`} onClose={() => setAdding(false)} />}
    </div>
  );
}
