import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BoardTop, EngineStrip, MoveStrip } from '../components/BoardTop';
import { Chess } from 'chess.js';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { Board } from '../components/Board';
import { EnginePanel } from '../components/EnginePanel';
import { ExplorerPanel } from '../components/ExplorerPanel';
import { AddToRepertoireDialog } from '../components/AddToRepertoire';
import { useArrowKeys } from '../components/MoveList';
import { Button, Icon, LinkButton, Tabs, toast } from '../components/ui';
import { lichessAnalysisUrl, sanSquares, START_FEN, tryMove, type Side } from '../lib/chess';
import { useEngine } from '../lib/engine';
import { useExplorer, useExplorerSource } from '../lib/explorer';
import { nameLine, positionName } from '../lib/libraryIndex';
import { movesParam, parseMovesParam, replaceQuery, useRoute } from '../lib/router';
import { NO_GAME, readGameInfo, type GameInfo } from '../lib/gameLink';
import { useFocusMode } from '../lib/focus';

/** One position in the analysis tree. children[0] is the main continuation; the rest are side lines. */
interface Node {
  id: number;
  san: string;
  fen: string;
  from?: string;
  to?: string;
  /** move number and side of the move that led here */
  no: number;
  white: boolean;
  children: Node[];
  parent?: Node;
}

let nextId = 1;
const sameBoard = (a: string, b: string) => a.split(' ').slice(0, 4).join(' ') === b.split(' ').slice(0, 4).join(' ');

function makeRoot(fen: string): Node {
  return { id: 0, san: '', fen, no: 0, white: false, children: [] };
}

/** Add (or find) the child of `parent` reached by `san`. */
function addMove(parent: Node, san: string): Node | null {
  const existing = parent.children.find((c) => c.san === san);
  if (existing) return existing;
  try {
    const c = new Chess(parent.fen);
    const m = c.move(san);
    const [, turn, , , , full] = parent.fen.split(' ');
    const node: Node = { id: nextId++, san: m.san, fen: c.fen(), from: m.from, to: m.to, no: Number(full) || 1, white: turn === 'w', children: [], parent };
    parent.children.push(node);
    return node;
  } catch {
    return null;
  }
}

const pathTo = (n: Node): Node[] => {
  const out: Node[] = [];
  for (let x: Node | undefined = n; x && x.parent; x = x.parent) out.unshift(x);
  return out;
};
const onMainLine = (n: Node) => pathTo(n).every((x) => x.parent!.children[0] === x);

function validFen(fen: string): boolean {
  try {
    new Chess(fen);
    return true;
  } catch {
    return false;
  }
}

/** FEN or PGN pasted by the user → start position and main line. */
function parseInput(text: string): { fen: string; sans: string[] } | string {
  const t = text.trim();
  if (!t) return 'Paste a FEN or a PGN first.';
  if (/^[1-8pnbrqkPNBRQK/]+ [wb]\b/.test(t)) return validFen(t) ? { fen: t, sans: [] } : 'That FEN isn’t a legal position.';
  try {
    const c = new Chess();
    c.loadPgn(t);
    const fen = c.getHeaders().FEN || START_FEN;
    return { fen, sans: c.history() };
  } catch {
    // Plain move text like "1. e4 e5 2. Nf3"
    const sans = t
      .replace(/\{[^}]*\}|\([^)]*\)|\d+\.(\.\.)?|[!?]+|1-0|0-1|1\/2-1\/2|\*/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    const c = new Chess();
    try {
      for (const s of sans) c.move(s);
      return { fen: START_FEN, sans: c.history() };
    } catch {
      return 'Couldn’t read that. Paste a FEN (like rnbqkbnr/pppppppp/8/… w KQkq - 0 1) or a PGN.';
    }
  }
}

/** ?fen= for a custom start, ?moves= for the line from there. */
function fromQuery(q: URLSearchParams): { root: Node; cur: Node; bad: boolean } {
  const qfen = q.get('fen');
  const fen = qfen && validFen(qfen) ? qfen : START_FEN;
  const root = makeRoot(fen);
  let cur = root;
  for (const san of parseMovesParam(q.get('moves'))) {
    const n = addMove(cur, san);
    if (!n) break;
    cur = n;
  }
  // ?at= opens a loaded game part-way through; the rest stays one "next" away.
  const at = q.get('at');
  if (at !== null && /^\d+$/.test(at)) {
    cur = root;
    for (let i = 0; i < +at && cur.children[0]; i++) cur = cur.children[0];
  }
  return { root, cur, bad: !!qfen && fen === START_FEN };
}

export function AnalysisPage({ explorerFirst = false }: { explorerFirst?: boolean }) {
  const route = useRoute();
  const [init] = useState(() => fromQuery(route.query));
  const root = useRef(init.root);
  const [cur, setCurState] = useState<Node>(init.cur);
  const [bad, setBad] = useState(init.bad);
  // The address we last wrote ourselves; any other change is a new link to load.
  const wrote = useRef(location.hash);
  const qs = route.query.toString();
  useEffect(() => {
    if (location.hash === wrote.current) return;
    wrote.current = location.hash;
    const r = fromQuery(route.query);
    root.current = r.root;
    setCurState(r.cur);
    setBad(r.bad);
    const sd = route.query.get('side');
    if (sd === 'w' || sd === 'b') setOrientation(sd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);
  const [orientation, setOrientation] = useState<Side>(route.query.get('side') === 'b' ? 'b' : 'w');
  const [tab, setTab] = useState<'explorer' | 'engine'>(explorerFirst ? 'explorer' : 'engine');
  // Phones: the app bars hide and the board stays pinned at the top while the panels scroll under it.
  useFocusMode(true);
  const [arrow, setArrow] = useState(true);
  const [loadOpen, setLoadOpen] = useState(false);
  const [loadText, setLoadText] = useState('');
  const [loadErr, setLoadErr] = useState('');
  const [adding, setAdding] = useState(false);

  const startFen = root.current.fen;
  const standardStart = sameBoard(startFen, START_FEN);
  const path = pathTo(cur);
  const sans = path.map((n) => n.san);

  const setCur = (n: Node) => {
    setCurState(n);
    const p = pathTo(n).map((x) => x.san);
    // Keep the moves after this one in the address too, so a reload keeps the whole line.
    const rest: string[] = [];
    for (let t = n; t.children[0]; t = t.children[0]) rest.push(t.children[0].san);
    replaceQuery({ fen: standardStart ? undefined : startFen, moves: movesParam([...p, ...rest]) || undefined, at: rest.length ? String(p.length) : undefined });
    wrote.current = location.hash;
  };

  const play = (san: string) => {
    const n = addMove(cur, san);
    if (!n) return false;
    bump();
    setCur(n);
    return true;
  };

  const onMove = (from: string, to: string) => {
    const r = tryMove(cur.fen, from, to);
    if (!r) return false;
    return play(r.san);
  };

  const lastOf = (n: Node) => {
    let x = n;
    while (x.children.length) x = x.children[0];
    return x;
  };

  useArrowKeys({
    prev: () => cur.parent && setCur(cur.parent),
    next: () => cur.children[0] && setCur(cur.children[0]),
    first: () => setCur(root.current),
    last: () => setCur(lastOf(cur)),
    flip: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
  });

  const deleteHere = () => {
    const p = cur.parent;
    if (!p) return;
    p.children = p.children.filter((c) => c !== cur);
    bump();
    setCur(p);
  };
  const promote = () => {
    for (const n of pathTo(cur)) {
      const sibs = n.parent!.children;
      sibs.splice(sibs.indexOf(n), 1);
      sibs.unshift(n);
    }
    bump();
  };
  const reset = () => {
    root.current = makeRoot(START_FEN);
    bump();
    setCurState(root.current);
    replaceQuery({ fen: undefined, moves: undefined, at: undefined, ...NO_GAME });
    wrote.current = location.hash;
  };

  const load = () => {
    const r = parseInput(loadText);
    if (typeof r === 'string') return setLoadErr(r);
    const rt = makeRoot(r.fen);
    let n = rt;
    for (const s of r.sans) n = addMove(n, s) ?? n;
    root.current = rt;
    setLoadErr('');
    setLoadOpen(false);
    setLoadText('');
    setOrientation(r.sans.length ? 'w' : (r.fen.split(' ')[1] as Side));
    bump();
    // Land on the starting position of a loaded game, so it can be stepped through.
    setCurState(rt);
    replaceQuery({ fen: sameBoard(r.fen, START_FEN) ? undefined : r.fen, moves: undefined, at: undefined, ...NO_GAME });
    wrote.current = location.hash;
    toast(r.sans.length ? `Loaded ${r.sans.length} moves.` : 'Position loaded.');
  };

  const copy = async (what: 'fen' | 'pgn') => {
    let text = cur.fen;
    if (what === 'pgn') {
      const c = new Chess(startFen);
      for (const s of sans) c.move(s);
      text = c.pgn();
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(what === 'fen' ? 'FEN copied.' : 'PGN copied.');
    } catch {
      window.prompt('Copy this:', text);
    }
  };

  // Engine: runs while the Engine tab is open; its best move can be drawn as an arrow.
  const engineOn = tab === 'engine';
  const eng = useEngine(cur.fen, engineOn);
  const shapes: DrawShape[] = [];
  if (engineOn && arrow) {
    eng.lines.slice(0, 2).forEach((l, i) => {
      const sq = l.pv[0] ? sanSquares(cur.fen, l.pv[0]) : null;
      if (sq) shapes.push({ orig: sq[0] as Key, dest: sq[1] as Key, brush: i === 0 ? 'blue' : 'paleBlue' });
    });
  }

  const { src } = useExplorerSource();
  const ex = useExplorer(cur.fen, src);
  const named = standardStart ? nameLine(sans) : null;
  const apiName = ex.status === 'ok' ? ex.data.opening?.name : undefined;
  // A game opened from your recent games: who played it, and the opening the site gave it.
  const game = readGameInfo(route.query);
  // No opening name for a position this deep: say which move it's after instead.
  const after = cur.parent ? `After ${cur.no}${cur.white ? '.' : '…'}${cur.san}` : '';
  const name = positionName(named) || apiName || game?.op || (sans.length ? after : standardStart ? 'Starting position' : 'Set-up position');

  /* ---------- the move tree, written out like a score sheet ---------- */
  const moveEl = (n: Node, showNo: boolean) => (
    <button key={n.id} type="button" className={`an-mv ${n === cur ? 'current' : ''}`} onClick={() => setCur(n)}>
      {(n.white || showNo) && <span className="an-no">{n.no}{n.white ? '.' : '…'}</span>}
      {n.san}
    </button>
  );
  const renderFrom = (parent: Node, forceNo: boolean, depth: number): ReactNode[] => {
    const out: ReactNode[] = [];
    let p = parent;
    let force = forceNo;
    while (p.children.length) {
      const [main, ...alts] = p.children;
      out.push(moveEl(main, force));
      force = false;
      for (const a of alts)
        out.push(
          <span key={`v${a.id}`} className={`an-var d${Math.min(depth, 2)}`}>
            {moveEl(a, true)}
            {renderFrom(a, false, depth + 1)}
          </span>,
        );
      if (alts.length) force = true;
      p = main;
    }
    return out;
  };
  const tree = renderFrom(root.current, true, 0);
  // The strip above the board shows the line you're on, including the moves after this one.
  const rest: Node[] = [];
  for (let t = cur; t.children[0]; t = t.children[0]) rest.push(t.children[0]);
  const stripNodes = [...path, ...rest];
  // On phones the score sheet is only needed when there are side lines to show.
  const hasSideLines = (function branches(n: Node): boolean {
    return n.children.length > 1 || n.children.some(branches);
  })(root.current);

  const tools = (
    <>
      <div className="btn-row an-tools">
        <Button size="sm" variant="ghost" icon="download" onClick={() => setLoadOpen((o) => !o)}>
          Load FEN / PGN
        </Button>
        <Button size="sm" variant="ghost" icon="file" onClick={() => copy('fen')}>
          Copy FEN
        </Button>
        <Button size="sm" variant="ghost" icon="list" onClick={() => copy('pgn')} disabled={!sans.length}>
          Copy PGN
        </Button>
        {standardStart && (
          <Button size="sm" variant="ghost" icon="plus" onClick={() => setAdding(true)} disabled={!sans.length}>
            Add to repertoire
          </Button>
        )}
        <Button size="sm" variant="ghost" icon="retry" onClick={reset} disabled={!cur.parent && !root.current.children.length && standardStart}>
          Reset
        </Button>
        <LinkButton size="sm" variant="ghost" icon="external" href={lichessAnalysisUrl(cur.fen)} target="_blank">
          Lichess
        </LinkButton>
      </div>
      {loadOpen && (
        <div className="an-load">
          <textarea
            value={loadText}
            onChange={(e) => setLoadText(e.target.value)}
            placeholder={'Paste a FEN, e.g.\nr1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3\n\n…or a PGN / move list, e.g.\n1. e4 e5 2. Nf3 Nc6'}
            rows={5}
            spellCheck={false}
            aria-label="FEN or PGN"
          />
          {loadErr && <p className="pz-msg bad">{loadErr}</p>}
          <div className="btn-row">
            <Button size="sm" variant="primary" onClick={load}>
              Load
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setLoadOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className="page analysis">
      <div className="page-head compact">
        <div>
          <h1>{game ? `${game.white} vs ${game.black}` : 'Analysis board'}</h1>
          <p className="lead">{game ? name : 'Play any moves, try side lines, and see what the engine and real games say.'}</p>
        </div>
      </div>

      {bad && (
        <div className="notice notice-warn" style={{ marginBottom: 12 }}>
          <Icon name="alert" />
          <div>The link’s position wasn’t legal, so the board starts from the initial position.</div>
        </div>
      )}

      <div className="board-layout">
        <div className="board-col">
          <div className="an-phone-head">
            <button
              className="icon-btn"
              aria-label="Back"
              onClick={() => (history.length > 1 ? history.back() : (location.hash = '#/'))}
            >
              <Icon name="left" />
            </button>
            <div className="an-head-text">
              <span className="bt-kicker">{game ? name : explorerFirst ? 'Opening explorer' : 'Analysis'}</span>
              <strong className="bt-name">{game ? `${game.white} vs ${game.black}` : name}</strong>
            </div>
            {named && (
              <a className="icon-btn" href={`#/opening/${named.opening.id}`} aria-label="Open in library" title="Open in library">
                <Icon name="book" />
              </a>
            )}
          </div>
          <BoardTop>
            <MoveStrip
              sans={stripNodes.map((n) => n.san)}
              ply={path.length}
              startPly={plyIndex(cur) - path.length}
              onSelect={(p) => setCur(stripNodes[p - 1])}
              classFor={(i) => (i >= path.length ? 'pre' : undefined)}
              label="Play a move for either side"
            />
            <EngineStrip fen={cur.fen} enabled={tab === 'engine'} plyOffset={plyIndex(cur)} onPlay={play} />
          </BoardTop>
          {game && <GamePlayer game={game} side={orientation === 'w' ? 'b' : 'w'} toMove={cur.fen.split(' ')[1] !== orientation} />}
          <Board fen={cur.fen} orientation={orientation} movable="both" onMove={onMove} lastMove={cur.from ? [cur.from, cur.to!] : undefined} shapes={shapes} />
          {game && <GamePlayer game={game} side={orientation} toMove={cur.fen.split(' ')[1] === orientation} />}
          <div className="board-controls">
            <button className="icon-btn jump-btn jump-first" onClick={() => setCur(root.current)} aria-label="Go to start" disabled={!cur.parent}>
              <Icon name="first" />
            </button>
            <button className="icon-btn step-btn" onClick={() => cur.parent && setCur(cur.parent)} aria-label="Previous move" disabled={!cur.parent}>
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={() => cur.children[0] && setCur(cur.children[0])} aria-label="Next move" disabled={!cur.children.length}>
              <Icon name="right" />
            </button>
            <button className="icon-btn jump-btn jump-last" onClick={() => setCur(lastOf(cur))} aria-label="Go to the end of this line" disabled={!cur.children.length}>
              <Icon name="last" />
            </button>
            <span className="grow" />
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board" title="Flip board (F)">
              <Icon name="flip" />
            </button>
          </div>
          <div className="an-tools-wrap desk">{tools}</div>
        </div>

        <div className="side-col">
          <div className="card tight an-explore">
            <Tabs
              value={tab}
              onChange={setTab}
              options={[
                { value: 'engine', label: 'Engine' },
                { value: 'explorer', label: 'Opening explorer' },
              ]}
            />
            {tab === 'engine' ? (
              <>
                <div className="hide-phone">
                  <EnginePanel fen={cur.fen} enabled plyOffset={plyIndex(cur)} onPlay={play} />
                </div>
                <label className="an-arrow-toggle small">
                  <input type="checkbox" checked={arrow} onChange={(e) => setArrow(e.target.checked)} /> Show the best moves as arrows
                </label>
              </>
            ) : (
              <ExplorerPanel fen={cur.fen} onPlay={play} title="Moves played here" />
            )}
          </div>

          {/* The engine and explorer come first; the moves of the game sit underneath. */}
          <div className={`card tight an-card ${hasSideLines ? '' : 'hide-phone'}`}>
            <div className="an-card-head">
              <span className="kicker">Moves</span>
              <span className="an-pos-name ellipsis" title={name}>
                {name}
              </span>
              {named && (
                <a className="icon-btn sm" href={`#/opening/${named.opening.id}`} aria-label="Open in library" title="Open in library">
                  <Icon name="book" size={15} />
                </a>
              )}
              <span className="grow" />
              {/* In a loaded game only side lines can be removed: the game itself stays as it is. */}
              {cur.parent && (!game || !onMainLine(cur)) && (
                <span className="an-node-actions">
                  {!onMainLine(cur) && (
                    <button className="linkish small" onClick={promote}>
                      Make main line
                    </button>
                  )}
                  <button className="icon-btn sm" onClick={deleteHere} aria-label="Delete from this move" title="Delete from this move">
                    <Icon name="trash" size={15} />
                  </button>
                </span>
              )}
            </div>
            <div className={`an-moves ${tree.length ? '' : 'empty'} ${hasSideLines ? '' : 'hide-phone'}`}>{tree.length ? tree : 'Play a move on the board, or pick one above.'}</div>
          </div>
          <div className="card tight an-tools-wrap mob">{tools}</div>
        </div>
      </div>

      {adding && <AddToRepertoireDialog line={sans} side={orientation} suggestedName={named?.opening.name} onClose={() => setAdding(false)} />}
    </div>
  );
}

/** A player's name, rating and result, on their side of the board. */
function GamePlayer({ game, side, toMove }: { game: GameInfo; side: Side; toMove: boolean }) {
  const name = side === 'w' ? game.white : game.black;
  const rating = side === 'w' ? game.wr : game.br;
  const r = game.res;
  const score = r === '1/2-1/2' ? '½' : r ? ((r === '1-0') === (side === 'w') ? '1' : '0') : '';
  return (
    <div className={`player-bar an-player ${toMove ? 'to-move' : ''}`}>
      <span className={`pdot ${side}`} aria-label={side === 'w' ? 'White' : 'Black'} />
      <span className="player-bar-name">{name}</span>
      {rating && <span className="muted small">{rating}</span>}
      {score && <span className={`player-bar-score mono ${score === '1' ? 'won' : ''}`}>{score}</span>}
    </div>
  );
}

/** Ply index of a position from the very first move (for EnginePanel's move numbers). */
function plyIndex(n: Node): number {
  const [, turn, , , , full] = n.fen.split(' ');
  return (Number(full) - 1) * 2 + (turn === 'b' ? 1 : 0);
}
