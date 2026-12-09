import { useState } from 'react';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { ExplorerPanel, StatsExplainer } from '../components/ExplorerPanel';
import { AddToRepertoireDialog } from '../components/AddToRepertoire';
import { Button, Icon, LinkButton } from '../components/ui';
import { fenAfter, isLegalLine, lastMoveSquares, lichessAnalysisUrl, tryMove, type Side } from '../lib/chess';
import { nameLine, positionName } from '../lib/libraryIndex';
import { movesParam, parseMovesParam, replaceQuery, useRoute } from '../lib/router';
import { useExplorer, useExplorerSource } from '../lib/explorer';

const EXPLAIN_KEY = 'ot.explorerExplainHidden';

export function ExplorerPage() {
  const route = useRoute();
  const initial = parseMovesParam(route.query.get('moves'));
  const [line, setLine] = useState<string[]>(isLegalLine(initial) ? initial : []);
  const [badLink] = useState(!isLegalLine(initial));
  const [ply, setPly] = useState(line.length);
  const [orientation, setOrientation] = useState<Side>(route.query.get('side') === 'b' ? 'b' : 'w');
  const [adding, setAdding] = useState(false);
  const [explainHidden, setExplainHidden] = useState(() => {
    try {
      // Folded unless the learner opened it – the board matters more, especially on a phone.
      return localStorage.getItem(EXPLAIN_KEY) !== '0';
    } catch {
      return true;
    }
  });

  const shown = line.slice(0, ply);
  const fen = fenAfter(shown);
  const { src } = useExplorerSource();
  const masters = useExplorer(fen, src);

  const update = (l: string[], p: number) => {
    setLine(l);
    setPly(p);
    replaceQuery({ moves: movesParam(l.slice(0, p)) || undefined });
  };

  const play = (san: string) => {
    if (line[ply] === san) return update(line, ply + 1);
    const l = [...shown, san];
    update(l, l.length);
  };

  const onMove = (from: string, to: string) => {
    const r = tryMove(fen, from, to);
    if (!r) return false;
    play(r.san);
    return true;
  };

  const go = (p: number) => {
    const np = Math.max(0, Math.min(line.length, p));
    setPly(np);
    replaceQuery({ moves: movesParam(line.slice(0, np)) || undefined });
  };

  useArrowKeys({
    prev: () => go(ply - 1),
    next: () => go(ply + 1),
    first: () => go(0),
    last: () => go(line.length),
    flip: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
  });

  const named = nameLine(shown);
  const apiName = masters.status === 'ok' ? masters.data.opening?.name : undefined;
  const name = positionName(named) || apiName || (shown.length ? 'Unnamed position' : 'Starting position');

  const hideExplain = (v: boolean) => {
    setExplainHidden(v);
    try {
      localStorage.setItem(EXPLAIN_KEY, v ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Opening explorer</h1>
          <p className="lead">Play moves on the board or click a move in the table to see what strong players chose here and how those games ended.</p>
        </div>
      </div>

      {badLink && (
        <div className="notice notice-warn" style={{ marginBottom: 16 }}>
          <Icon name="alert" />
          <div>The link contained moves that aren’t legal, so the explorer started from the initial position.</div>
        </div>
      )}

      {!explainHidden ? (
        <div className="notice explainer">
          <Icon name="info" />
          <div className="grow">
            <StatsExplainer />
          </div>
          <button className="icon-btn tiny" onClick={() => hideExplain(true)} aria-label="Hide explanation">
            <Icon name="x" size={14} />
          </button>
        </div>
      ) : (
        <button className="link small" onClick={() => hideExplain(false)} style={{ marginBottom: 12 }}>
          <Icon name="info" size={14} /> What do these statistics mean?
        </button>
      )}

      <div className="board-layout">
        <div className="board-col">
          <Board fen={fen} orientation={orientation} movable="both" onMove={onMove} lastMove={lastMoveSquares(shown)} />
          <div className="board-controls">
            <button className="icon-btn step-btn" onClick={() => go(ply - 1)} aria-label="Previous move">
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={() => go(ply + 1)} aria-label="Next move">
              <Icon name="right" />
            </button>
            <span className="grow" />
            <button className="icon-btn" onClick={() => go(0)} aria-label="Go to start">
              <Icon name="first" />
            </button>
            <button className="icon-btn" onClick={() => go(line.length)} aria-label="Go to last move">
              <Icon name="last" />
            </button>
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board" title="Flip board (F)">
              <Icon name="flip" />
            </button>
          </div>
        </div>

        <div className="side-col">
          <div className="card tight">
            <div className="position-name">
              <div>
                <div className="kicker">Position</div>
                <strong>{name}</strong>
                {named && (
                  <a className="link small block" href={`#/opening/${named.opening.id}`}>
                    Open in library <Icon name="right" size={13} />
                  </a>
                )}
              </div>
              <div className="btn-row">
                <Button size="sm" icon="plus" onClick={() => setAdding(true)} disabled={!shown.length}>
                  Add to repertoire
                </Button>
              </div>
            </div>
            <MoveList sans={line} ply={ply} onSelect={go} emptyText="Play a move, or pick one below." />
            {/* always rendered (disabled at the start) so the card keeps its height */}
            <div className="btn-row" style={{ marginTop: 8 }}>
                <Button size="sm" variant="ghost" icon="retry" onClick={() => update([], 0)} disabled={!line.length}>
                  Reset
                </Button>
                <LinkButton size="sm" variant="ghost" icon="external" href={lichessAnalysisUrl(fen)} target="_blank">
                  Open on Lichess
                </LinkButton>
              </div>
          </div>
          <div className="card tight">
            <ExplorerPanel fen={fen} onPlay={play} title="Moves played here" />
          </div>
        </div>
      </div>

      {adding && (
        <AddToRepertoireDialog line={shown} side={orientation} suggestedName={named?.opening.name} onClose={() => setAdding(false)} />
      )}
    </div>
  );
}
