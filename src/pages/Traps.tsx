import { playSound } from '../lib/sound';
import { BoardTop, MoveStrip } from '../components/BoardTop';
import { useEffect, useMemo, useState } from 'react';
import type { Key } from '@lichess-org/chessground/types';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { AddToRepertoireDialog } from '../components/AddToRepertoire';
import { Button, EmptyState, Icon, LinkButton, Section } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sanSquares, sideAtPly, sideName, tryMove, type Side } from '../lib/chess';
import { TRAPS, type Trap } from '../data/traps';
import { useFocusMode } from '../lib/focus';
import { replyFactor } from '../lib/settings';
import { sourceLabel, useExplorerSource } from '../lib/explorer';
import { choiceText, sharePct, useOpponentChoices } from '../lib/oppChoices';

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

/* Progress: learned = finished once with arrows, mastered = sprung from memory without a slip. */
const PROGRESS_KEY = 'ot.traps';
type TrapProgress = Record<string, { learned?: boolean; mastered?: boolean }>;
function readProgress(): TrapProgress {
  try {
    return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
  } catch {
    return {};
  }
}
function markTrap(id: string, what: 'learned' | 'mastered') {
  const p = readProgress();
  p[id] = { ...p[id], learned: true, ...(what === 'mastered' ? { mastered: true } : {}) };
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
}

const isMate = (t: Trap) => t.result === 'Checkmate';
const shortResult = (r: string) => r.replace(/ \(.*\)$/, '');

function TrapList() {
  const [side, setSide] = useState<'all' | Side>(() => (localStorage.getItem('ot.traps.side') as 'all' | Side) || 'all');
  const pick = (v: 'all' | Side) => {
    setSide(v);
    localStorage.setItem('ot.traps.side', v);
  };
  const progress = useMemo(readProgress, []);
  const list = TRAPS.filter((t) => side === 'all' || t.trapper === side);
  const mastered = TRAPS.filter((t) => progress[t.id]?.mastered).length;
  const nextUp = list.find((t) => !progress[t.id]?.mastered);
  const counts = { all: TRAPS.length, w: TRAPS.filter((t) => t.trapper === 'w').length, b: TRAPS.filter((t) => t.trapper === 'b').length };

  return (
    <div className="page traps-page">
      <div className="page-head compact">
        <div>
          <h1>Opening traps</h1>
          <p className="lead">Win in under 15 moves against careless opponents – and never fall for these yourself.</p>
        </div>
      </div>

      <section className="card traps-hero">
        <div className="th-progress">
          <span className="kicker">Your traps</span>
          <div className="th-count">
            <strong>{mastered}</strong>
            <span className="muted">/ {TRAPS.length} mastered</span>
          </div>
          <div className="progress">
            <i style={{ transform: `scaleX(${mastered / TRAPS.length})` }} />
          </div>
        </div>
        <ol className="th-steps" aria-label="How it works">
          <li>
            <Icon name="bulb" size={16} />
            <span>
              <strong>Learn</strong>
            </span>
          </li>
          <li>
            <Icon name="eye" size={16} />
            <span>
              <strong>Watch</strong>
            </span>
          </li>
          <li>
            <Icon name="target" size={16} />
            <span>
              <strong>From memory</strong>
            </span>
          </li>
        </ol>
        {nextUp && (
          <LinkButton href={`#/traps/${nextUp.id}`} variant="primary" icon="play" className="th-go">
            {progress[nextUp.id]?.learned ? 'Master' : 'Learn'}: {nextUp.name}
          </LinkButton>
        )}
      </section>

      <div className="traps-filter">
        <div className="seg" role="radiogroup" aria-label="Side">
          {(
            [
              ['all', 'All'],
              ['w', 'As White'],
              ['b', 'As Black'],
            ] as ['all' | Side, string][]
          ).map(([v, l]) => (
            <button key={v} role="radio" aria-checked={side === v} className={side === v ? 'active' : ''} onClick={() => pick(v)}>
              {l} <span className="seg-n">{counts[v]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="trap-list">
        {list.map((t) => {
          const sans = t.moves.split(' ');
          const st = progress[t.id];
          return (
            <a key={t.id} href={`#/traps/${t.id}`} className={`trap-tile ${isMate(t) ? 'mate' : 'win'}`}>
              <div className="trap-thumb">
                <Board preview fen={fenAfter(sans)} orientation={t.trapper} lastMove={lastMoveSquares(sans)} />
              </div>
              <div className="trap-info">
                <div className="trap-meta">
                  <span className={`trap-result ${isMate(t) ? 'mate' : 'win'}`}>
                    <Icon name={isMate(t) ? 'crown' : 'target'} size={12} /> {shortResult(t.result)}
                  </span>
                  <span className="muted xsmall">
                    {Math.ceil(sans.length / 2)} moves · {t.level}
                  </span>
                  {t.kind === 'mistake' && <span className="tag trap-kind">Common mistake</span>}
                </div>
                <strong className="trap-name">{t.name}</strong>
                <span className="trap-opening muted small">
                  <span className={`dot side-${t.trapper}`} /> {t.opening}
                </span>
                <p className="trap-sum muted small">{t.summary}</p>
              </div>
              {st?.mastered ? (
                <span className="trap-status done" title="Mastered">
                  <Icon name="check" size={14} />
                </span>
              ) : st?.learned ? (
                <span className="trap-status learned" title="Learned – now play it from memory" />
              ) : null}
            </a>
          );
        })}
      </div>
      <p className="muted xsmall">
        Traps work against unprepared opponents. Several of these openings are objectively dubious – each trap shows how the victim should play
        instead.
      </p>
    </div>
  );
}

/** "Common path" when every opponent move before the mistake is popular. */
function pathSummary(choices: { ply: number; share: number | null }[], mistake: number): string {
  const before = choices.filter((c) => c.ply < mistake && c.share !== null);
  if (!before.length) return '';
  const min = Math.min(...before.map((c) => c.share!));
  return min >= 0.2 ? 'Common path' : min >= 0.05 ? 'Fairly common' : 'Has a rare step';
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
  useFocusMode(true);
  const { src, connected } = useExplorerSource();
  const victim: Side = trap.trapper === 'w' ? 'b' : 'w';
  const opp = useOpponentChoices(sans, victim, trap.mistake, src);
  const who = src.db === 'masters' ? 'masters' : 'players';

  const fen = fenAfter(sans.slice(0, ply));
  const interactive = mode === 'learn' || mode === 'play';
  const userTurn = interactive && ply < N && sideAtPly(ply) === trap.trapper;
  const done = ply === N;

  // Auto-play the victim's moves. When learning, leave time to read the note on your move.
  useEffect(() => {
    if (!interactive || ply >= N || sideAtPly(ply) === trap.trapper) return;
    const readNote = mode === 'learn' && ply > 0 && trap.notes[ply - 1];
    const t = setTimeout(() => setPly((p) => p + 1), (ply === 0 ? 500 : readNote ? 1800 : mode === 'learn' ? 900 : 650) * replyFactor());
    return () => clearTimeout(t);
  }, [interactive, mode, ply, N, trap]);

  useEffect(() => {
    if (!Object.keys(flash).length) return;
    const t = setTimeout(() => setFlash({}), 700);
    return () => clearTimeout(t);
  }, [flash]);

  useEffect(() => {
    if (ply !== N) return;
    if (mode === 'learn' || (mode === 'play' && misses === 0)) playSound('solved');
    if (mode === 'learn') markTrap(trap.id, 'learned');
    if (mode === 'play' && misses === 0) markTrap(trap.id, 'mastered');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ply]);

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
      playSound('correct');
      setHint(0);
      setPly(ply + 1);
      return true;
    }
    setFlash({ [to]: 'hl-bad' });
    playSound('wrong');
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
    <div className="page lesson-page trap-page">
      <div className="trap-top">
        <a href="#/traps" className="link small">
          <Icon name="left" size={15} /> Traps
        </a>
        <span className="trap-top-name">{trap.name}</span>
        <span className={`trap-result ${isMate(trap) ? 'mate' : 'win'}`}>
          <Icon name={isMate(trap) ? 'crown' : 'target'} size={12} /> {shortResult(trap.result)}
        </span>
      </div>
      <div className="board-layout">
        <div className="board-col">
          <BoardTop>
            <MoveStrip
              sans={interactive && !done ? sans.slice(0, ply) : sans}
              ply={ply}
              onSelect={mode === 'watch' ? setPly : undefined}
              classFor={(i) => (i === trap.mistake && (mode === 'watch' || done) ? 'mistake' : undefined)}
            />
          </BoardTop>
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
            <button className="icon-btn jump-btn jump-first" onClick={() => mode === 'watch' && setPly(0)} disabled={interactive} aria-label="Start">
              <Icon name="first" />
            </button>
            <button className="icon-btn jump-btn jump-last" onClick={() => mode === 'watch' && setPly(N)} disabled={interactive} aria-label="End">
              <Icon name="last" />
            </button>
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board">
              <Icon name="flip" />
            </button>
          </div>
        </div>
        <div className="side-col">
          <div className="lesson-head trap-head">
            <h1 className="h3">{trap.name}</h1>
            <p className="muted small">
              <span className={`dot side-${trap.trapper}`} /> For {sideName(trap.trapper)} · {trap.opening} · {trap.level}
              {trap.openingId && (
                <>
                  {' · '}
                  <a href={`#/opening/${trap.openingId}`}>open in the library</a>
                </>
              )}
            </p>
          </div>

          <div className="seg trap-modes">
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
                {(() => {
                  const c = opp.choices.find((x) => x.ply === lastPly);
                  const t = c && choiceText(c, isMistake, who);
                  return t ? (
                    <p className="opp-share">
                      <Icon name="chart" size={13} /> {t}
                    </p>
                  ) : null;
                })()}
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
                    {trap.payoff && (
                      <p className="trap-payoff">
                        <strong>What you win:</strong> {trap.payoff}
                      </p>
                    )}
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
                  {trap.openingId && (
                    <LinkButton icon="play" href={`#/play?o=${trap.openingId}&side=${trap.trapper}`}>
                      Try it against a bot
                    </LinkButton>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="trap-folds">
            {trap.payoff && !done && (
              <Section id="trap-payoff" title="What you win" icon="target" summary={shortResult(trap.result)}>
                <p className="small no-margin">{trap.payoff}</p>
              </Section>
            )}
            <Section
              id="trap-path"
              title="How opponents walk into it"
              icon="chart"
              summary={pathSummary(opp.choices, trap.mistake)}
            >
              <p className="small muted no-margin">
                Every move your opponent makes on the way, and how often it is chosen in {sourceLabel(src, true)}. A trap is worth
                learning when the moves before the mistake are ones people really play.
              </p>
              <ol className="opp-path">
                {sans.slice(0, trap.mistake + 1).map((san, i) => {
                  if (sideAtPly(i) !== victim) return null;
                  const c = opp.choices.find((x) => x.ply === i);
                  const share = c?.share ?? null;
                  return (
                    <li key={i} className={i === trap.mistake ? 'is-mistake' : ''}>
                      <span className="mono">{formatLine([san], i)}</span>
                      <span className="opp-bar" aria-hidden>
                        <span style={{ width: `${Math.round((share ?? 0) * 100)}%` }} />
                      </span>
                      <span className="opp-pct">{c ? (share === null ? 'few' : sharePct(share)) : opp.loading ? '…' : '–'}</span>
                      <span>
                        {i !== trap.mistake && c?.rank === 1 && share !== null && (
                          <span className="tag" title="The most played move here">top</span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="muted xsmall no-margin">The move in red is the mistake. “few” means too few games to count.</p>
              {opp.error && <p className="small warn-text">{opp.error}</p>}
              {!connected && (
                <p className="muted xsmall no-margin">
                  These are master games, where traps are rare. <a href="#/settings">Connect Lichess</a> to see how online players at your level
                  play.
                </p>
              )}
            </Section>
            <Section id="trap-avoid" title="How to avoid it" icon="alert" summary="If you’re on the other side">
              <p className="small no-margin">{trap.avoid}</p>
            </Section>
            <Section
              id="trap-moves"
              title={<><span className="hide-phone">All moves</span><span className="phone-only">Source</span></>}
              icon="list"
              summary={<span className="hide-phone">{Math.ceil(N / 2)} moves</span>}
            >
              <MoveList
                className="hide-phone"
                sans={interactive && !done ? sans.slice(0, ply) : sans}
                ply={ply}
                onSelect={mode === 'watch' ? setPly : undefined}
                classFor={(i) => (i === trap.mistake && (mode === 'watch' || done) ? 'mistake' : undefined)}
              />
              <p className="muted xsmall">
                {trap.source ? (
                  <>
                    Background: <a href={`https://en.wikipedia.org/wiki/${trap.source}`} target="_blank" rel="noreferrer">Wikipedia</a>.{' '}
                  </>
                ) : (
                  'Written for this site. '
                )}
                Lines replayed and checked move by move.
              </p>
            </Section>
          </div>
        </div>
      </div>
      {adding && <AddToRepertoireDialog line={sans} side={trap.trapper} suggestedName={`Traps for ${sideName(trap.trapper)}`} onClose={() => setAdding(false)} />}
    </div>
  );
}
