import { useEffect, useMemo, useState } from 'react';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { Board } from '../components/Board';
import { Button, EmptyState, Icon, LinkButton, Spinner } from '../components/ui';
import { evalFen, winChance } from '../lib/batchEngine';
import { formatLine, lastMoveSquares, sanSquares, sideName, tryMove } from '../lib/chess';
import { useFocusMode } from '../lib/focus';
import { GOOD_ENOUGH } from '../lib/mistakes';
import { href, movesParam } from '../lib/router';
import { deleteMistake, dueMistakes, recordMistake, useStore, type MistakeCard } from '../lib/store';
import { playSound } from '../lib/sound';

const dateText = (t: number) => (t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');
const lossText = (l: number) => (l >= 0.35 ? 'a big mistake' : 'a mistake');

/** Your own opening mistakes, found by checking your games, brought back until you fix them. */
export function MistakesPage() {
  const cards = useStore((s) => s.mistakes);
  const [queue, setQueue] = useState<string[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState({ ok: 0, miss: 0 });
  const due = dueMistakes(cards);
  const sorted = useMemo(() => [...cards].sort((a, b) => a.due - b.due || b.times - a.times), [cards]);

  const start = (list: MistakeCard[]) => {
    setQueue(list.map((c) => c.id));
    setIdx(0);
    setScore({ ok: 0, miss: 0 });
  };

  if (queue) {
    const card = cards.find((c) => c.id === queue[idx]);
    if (idx >= queue.length || !card)
      return (
        <div className="page narrow">
          <section className="card mk-done">
            <span className="complete-icon">
              <Icon name="check" size={20} />
            </span>
            <h2 className="h3">Round finished</h2>
            <p className="muted">
              {score.ok} fixed first time · {score.miss} to see again. Positions you got right come back in a day, then less and less often.
            </p>
            <div className="btn-row">
              <Button variant="primary" onClick={() => setQueue(null)}>
                Done
              </Button>
            </div>
          </section>
        </div>
      );
    return (
      <MistakeTrainer
        key={card.id + ':' + idx}
        card={card}
        pos={idx + 1}
        total={queue.length}
        onDone={(ok) => setScore((s) => (ok ? { ...s, ok: s.ok + 1 } : { ...s, miss: s.miss + 1 }))}
        onNext={() => setIdx((i) => i + 1)}
        onQuit={() => setQueue(null)}
      />
    );
  }

  return (
    <div className="page mk-page">
      <div className="page-head compact">
        <div>
          <nav className="crumbs">
            <a href="#/games">My games</a>
            <Icon name="right" size={14} />
            <span>Mistakes</span>
          </nav>
          <h1>Your mistakes</h1>
          <p className="lead">Positions from your own games where your move cost you. Find the better move – each one comes back until it sticks.</p>
        </div>
      </div>
      {!cards.length ? (
        <EmptyState icon="target" title="No mistakes saved yet" action={<LinkButton variant="primary" href="#/games">Check my games</LinkButton>}>
          On My games, load your games and press “Find my mistakes”. Stockfish checks your opening moves on this device.
        </EmptyState>
      ) : (
        <>
          <section className="card mk-start">
            <div>
              <strong className="mk-big">{due.length}</strong> <span className="muted">to retry now</span>
              <div className="muted small">{cards.length} saved from your games</div>
            </div>
            <div className="btn-row">
              {due.length > 0 ? (
                <Button variant="primary" icon="play" onClick={() => start(due.slice(0, 15))}>
                  Retry {Math.min(15, due.length)}
                </Button>
              ) : (
                <span className="ok-text small">All caught up.</span>
              )}
              <Button variant={due.length ? 'ghost' : 'secondary'} icon="retry" onClick={() => start(sorted.slice(0, 15))}>
                Practise any
              </Button>
              <LinkButton variant="ghost" icon="search" href="#/games">
                Check more games
              </LinkButton>
            </div>
          </section>
          <div className="mk-list">
            {sorted.map((c) => (
              <div key={c.id} className="mk-row">
                <div className="mk-thumb">
                  <Board preview fen={c.fen} orientation={c.color} lastMove={lastMoveSquares(c.line)} evalBar={false} />
                </div>
                <div className="mk-info">
                  <span className="mono small">
                    {formatLine([c.played], c.line.length)}?
                    {c.tries > 0 && (
                      <>
                        {' '}
                        <span className="muted">→</span> <span className="ok-text">{c.best[0]}</span>
                      </>
                    )}
                  </span>
                  <span className="muted xsmall">
                    vs {c.opponent} · {dateText(c.at)}
                    {c.times > 1 ? ` · in ${c.times} games` : ''}
                  </span>
                  <span className="xsmall">{c.box >= 3 ? <span className="ok-text">Fixed</span> : c.due <= Date.now() ? 'Due now' : `Next in ${Math.max(1, Math.round((c.due - Date.now()) / 86400000))} d`}</span>
                </div>
                <button className="icon-btn" aria-label="Remove this position" title="Remove" onClick={() => deleteMistake(c.id)}>
                  <Icon name="trash" size={16} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

type Phase = { kind: 'solve' } | { kind: 'checking'; san: string; fen: string; sq: [string, string] } | { kind: 'done'; ok: boolean; san?: string; fen?: string; sq?: [string, string]; note: string };

function MistakeTrainer({ card, pos, total, onDone, onNext, onQuit }: { card: MistakeCard; pos: number; total: number; onDone: (ok: boolean) => void; onNext: () => void; onQuit: () => void }) {
  useFocusMode(true);
  const [phase, setPhase] = useState<Phase>({ kind: 'solve' });
  const [missed, setMissed] = useState(false);
  const [hint, setHint] = useState(0);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [orientation, setOrientation] = useState(card.color);

  const finish = (ok: boolean, note: string, played?: { san: string; fen: string; sq: [string, string] }) => {
    const clean = ok && !missed && hint === 0;
    recordMistake(card.id, clean);
    onDone(clean);
    playSound(clean ? 'solved' : ok ? 'correct' : 'failed');
    setPhase({ kind: 'done', ok: clean, note, ...played });
  };

  const onMove = (from: string, to: string) => {
    if (phase.kind !== 'solve') return false;
    const r = tryMove(card.fen, from, to);
    if (!r) return false;
    const sq: [string, string] = [from, to];
    if (card.best.includes(r.san)) {
      finish(true, r.san === card.best[0] ? `${r.san} is the move.` : `${r.san} works too – Stockfish’s first choice is ${card.best[0]}.`, { ...r, sq });
      return true;
    }
    if (r.san === card.played) {
      setMissed(true);
      playSound('wrong');
      setMsg({ tone: 'bad', text: `${r.san} is what you played in the game – that’s the mistake. Look for something better.` });
      return false;
    }
    // Something else: ask Stockfish whether it's as good as the best move.
    setPhase({ kind: 'checking', ...r, sq });
    return true;
  };

  useEffect(() => {
    if (phase.kind !== 'checking') return;
    let live = true;
    Promise.all([evalFen(card.fen, 12), evalFen(phase.fen, 12)]).then(([pre, post]) => {
      if (!live) return;
      const best = pre.moves[0]?.cp ?? 0;
      const lost = winChance(best) - winChance(-post.cp);
      if (lost <= GOOD_ENOUGH) finish(true, `${phase.san} is fine too – about as good as ${card.best[0]}.`, phase);
      else {
        setMissed(true);
        playSound('wrong');
        setMsg({ tone: 'bad', text: `${phase.san} isn’t it either – Stockfish finds something clearly better. Try again.` });
        setPhase({ kind: 'solve' });
      }
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const solving = phase.kind === 'solve';
  const done = phase.kind === 'done' ? phase : null;
  const boardFen = phase.kind === 'solve' ? card.fen : (phase.fen ?? card.fen);
  const lastMove = phase.kind !== 'solve' && phase.sq ? phase.sq : lastMoveSquares(card.line);
  const bestSq = sanSquares(card.fen, card.best[0]);
  const k = (s: string) => s as Key;
  const shapes: DrawShape[] =
    solving && hint > 0 && bestSq
      ? hint === 1
        ? [{ orig: k(bestSq[0]), brush: 'green' }]
        : [{ orig: k(bestSq[0]), dest: k(bestSq[1]), brush: 'green' }]
      : done && bestSq && !done.ok && done.san !== card.best[0]
        ? [{ orig: k(bestSq[0]), dest: k(bestSq[1]), brush: 'green' }]
        : [];
  const playedSq = sanSquares(card.fen, card.played);
  if (solving && playedSq && missed) shapes.push({ orig: k(playedSq[0]), dest: k(playedSq[1]), brush: 'red' });

  return (
    <div className="page pz-play mk-play">
      <div className="pz-head-row">
        <button className="linkish small" onClick={onQuit}>
          <Icon name="x" size={14} /> End
        </button>
        <span className="muted small">
          {pos} of {total}
        </span>
      </div>
      <div className="board-layout">
        <div className="board-col">
          <Board fen={boardFen} orientation={orientation} movable={solving ? card.color : null} onMove={onMove} lastMove={lastMove as [string, string] | undefined} shapes={shapes} evalBar={false} />
          <div className="board-controls">
            <span className="grow" />
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board">
              <Icon name="flip" />
            </button>
          </div>
        </div>
        <div className="side-col">
          <div className={`card pz-bubble ${done ? (done.ok ? 'ok' : 'miss') : ''}`}>
            {!done ? (
              <>
                <p className="pz-say">
                  <span className={`dot side-${card.color}`} />
                  <span>
                    Your game vs <strong>{card.opponent}</strong>
                    {card.at ? `, ${dateText(card.at)}` : ''}. You played <strong className="mono">{card.played}</strong> here – {lossText(card.loss)}.{' '}
                    <strong>Find a better move for {sideName(card.color)}.</strong>
                  </span>
                </p>
                {phase.kind === 'checking' && (
                  <p className="pz-msg muted small">
                    <Spinner /> Checking {phase.san}…
                  </p>
                )}
                {msg && solving && <p className={`pz-msg ${msg.tone}`}>{msg.text}</p>}
                {solving && (
                  <div className="btn-row">
                    <Button size="sm" icon="bulb" onClick={() => setHint((h) => Math.min(2, h + 1))} disabled={hint >= 2}>
                      {hint === 0 ? 'Hint' : 'Show move'}
                    </Button>
                    <Button size="sm" variant="ghost" icon="eye" onClick={() => finish(false, `The better move was ${card.best[0]}.`)}>
                      Show answer
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="pz-result">
                  <span className={`complete-icon ${done.ok ? '' : 'warn'}`}>
                    <Icon name={done.ok ? 'check' : 'retry'} size={18} />
                  </span>
                  <div className="grow">
                    <strong>{done.ok ? 'Fixed!' : 'This one comes back soon'}</strong>
                    <div className="muted small">{done.note}</div>
                  </div>
                </div>
                {card.pv.length > 0 && (
                  <p className="pz-line mono small">
                    <span className="muted">Best line: </span>
                    {formatLine(card.pv.slice(0, 6), card.line.length)}
                  </p>
                )}
                <div className="btn-row">
                  <Button variant="primary" iconRight="right" onClick={onNext}>
                    {pos < total ? 'Next' : 'Finish'}
                  </Button>
                  <LinkButton size="sm" variant="ghost" icon="search" href={href('/analysis', { moves: movesParam([...card.line, ...card.pv.slice(0, 6)]), at: String(card.line.length), side: card.color })}>
                    Analyse
                  </LinkButton>
                  <a className="btn btn-ghost btn-sm" href={card.gameUrl} target="_blank" rel="noreferrer">
                    <Icon name="external" size={15} /> Your game
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
