import { PgnImportDialog } from './Studies';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { ExplorerPanel } from '../components/ExplorerPanel';
import { Button, EmptyState, Icon, LinkButton, Modal, SideBadge, Tag, toast } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sideAtPly, sideName, tryMove, turnOf, type Side } from '../lib/chess';
import { nameLine, positionName } from '../lib/libraryIndex';
import { href, navigate } from '../lib/router';
import {
  addLine,
  allLines,
  countMoves,
  createRepertoire,
  deleteBranch,
  deleteRepertoire,
  findNode,
  promoteBranch,
  renameRepertoire,
  setComment,
  storedPrefix,
  useStore,
  type RepNode,
  type Repertoire,
} from '../lib/store';

export function RepertoirePage({ id }: { id?: string }) {
  const reps = useStore((s) => s.repertoires);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const rep = reps.find((r) => r.id === id) ?? (id ? undefined : reps[0]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Repertoire</h1>
          <p className="lead">Your opening choices, organised as a move tree. Play moves on the board to add them.</p>
        </div>
        <div className="btn-row">
          <Button icon="download" onClick={() => setImporting(true)}>
            Import PGN
          </Button>
          <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
            New repertoire
          </Button>
        </div>
      </div>

      {reps.length === 0 ? (
        <EmptyState
          icon="tree"
          title="You don’t have a repertoire yet"
          action={
            <div className="btn-row center">
              <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
                Create a repertoire
              </Button>
              <LinkButton href="#/library" icon="book">
                Start from the library
              </LinkButton>
            </div>
          }
        >
          A repertoire is the set of moves you plan to play. Create one for White and one for Black, or add lines straight
          from a lesson.
        </EmptyState>
      ) : (
        <div className="rep-layout">
          <aside className="rep-list" aria-label="Your repertoires">
            {(['w', 'b'] as Side[]).map((side) => {
              const list = reps.filter((r) => r.side === side);
              return (
                <div key={side} className="rep-group">
                  <div className="rep-group-title">
                    <SideBadge side={side} />
                  </div>
                  {list.length === 0 && (
                    <button className="rep-item ghost" onClick={() => setCreating(true)}>
                      <Icon name="plus" size={15} /> Add a {sideName(side)} repertoire
                    </button>
                  )}
                  {list.map((r) => (
                    <a key={r.id} href={`#/repertoire/${r.id}`} className={`rep-item ${rep?.id === r.id ? 'active' : ''}`}>
                      <span className="grow">{r.name}</span>
                      <span className="muted small">{allLines(r.root).length}</span>
                    </a>
                  ))}
                </div>
              );
            })}
          </aside>
          <div className="rep-main">
            {rep ? (
              <Builder key={rep.id} rep={rep} />
            ) : (
              <EmptyState icon="tree" title="Repertoire not found" action={<LinkButton href="#/repertoire">Show my repertoires</LinkButton>}>
                It may have been deleted.
              </EmptyState>
            )}
          </div>
        </div>
      )}

      {creating && <NewRepertoireDialog onClose={() => setCreating(false)} />}
      {importing && <PgnImportDialog mode="repertoire" onClose={() => setImporting(false)} />}
    </div>
  );
}

function NewRepertoireDialog({ onClose }: { onClose: () => void }) {
  const [side, setSide] = useState<Side>('w');
  const [name, setName] = useState('');
  const create = () => {
    const r = createRepertoire(name || `My ${sideName(side)} repertoire`, side);
    onClose();
    navigate(`/repertoire/${r.id}`);
  };
  return (
    <Modal
      title="New repertoire"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={create}>
            Create
          </Button>
        </>
      }
    >
      <div className="field">
        <label>I play</label>
        <div className="seg">
          {(['w', 'b'] as Side[]).map((s) => (
            <button key={s} className={side === s ? 'active' : ''} onClick={() => setSide(s)}>
              <SideBadge side={s} />
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="rep-name">Name</label>
        <input
          id="rep-name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={side === 'w' ? 'e.g. 1.e4 for White' : 'e.g. Caro–Kann vs 1.e4'}
          onKeyDown={(e) => e.key === 'Enter' && create()}
        />
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */

function toPgn(rep: Repertoire): string {
  const esc = (s: string) => s.replace(/[{}]/g, '');
  const moves = (parent: RepNode, ply: number, forceNum: boolean): string => {
    if (!parent.children.length) return '';
    const [main, ...alts] = parent.children;
    const num = (p: number, force: boolean) => (p % 2 === 0 ? `${p / 2 + 1}. ` : force ? `${Math.floor(p / 2) + 1}... ` : '');
    const one = (n: RepNode, force: boolean) => `${num(ply, force)}${n.san}${n.comment ? ` {${esc(n.comment)}}` : ''}`;
    let out = one(main, forceNum);
    for (const a of alts) out += ` (${one(a, true)} ${moves(a, ply + 1, !!a.comment)})`.replace(/ \)$/, ')');
    const rest = moves(main, ply + 1, alts.length > 0 || !!main.comment);
    return rest ? `${out} ${rest}` : out;
  };
  return `[Event "${rep.name}"]\n[Site "Opening Trainer"]\n[Result "*"]\n\n${moves(rep.root, 0, false)} *\n`;
}

function Builder({ rep }: { rep: Repertoire }) {
  const [path, setPath] = useState<string[]>([]);
  const [ply, setPly] = useState(0);
  const [orientation, setOrientation] = useState<Side>(rep.side);
  const [confirmDelete, setConfirmDelete] = useState<null | 'move' | 'rep'>(null);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(rep.name);

  const stored = storedPrefix(rep.root, path);
  const drafts = path.length - stored;
  const shown = path.slice(0, ply);
  const fen = fenAfter(shown);
  const node = ply <= stored ? findNode(rep.root, shown) : null;
  const children = node?.children ?? [];
  const toMove = turnOf(fen);
  const yourTurn = toMove === rep.side;
  const lines = useMemo(() => allLines(rep.root), [rep.root]);
  const name = positionName(nameLine(shown));
  const currentNode = ply > 0 && ply <= stored ? findNode(rep.root, shown) : null;
  const [note, setNote] = useState(currentNode?.comment ?? '');
  useEffect(() => setNote(currentNode?.comment ?? ''), [currentNode?.comment, ply, path.join(' ')]);

  const play = (san: string) => {
    if (path[ply] === san) {
      setPly(ply + 1);
      return;
    }
    const np = [...shown, san];
    // If the new move exists in the tree, follow the stored main line so the user sees it.
    setPath(np);
    setPly(np.length);
  };

  const onMove = (from: string, to: string) => {
    const r = tryMove(fen, from, to);
    if (!r) return false;
    play(r.san);
    return true;
  };

  const go = (p: number) => setPly(Math.max(0, Math.min(path.length, p)));
  useArrowKeys({
    prev: () => go(ply - 1),
    next: () => {
      if (ply < path.length) go(ply + 1);
      else if (children[0]) play(children[0].san);
    },
    first: () => go(0),
    last: () => go(path.length),
    flip: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
  });

  const save = () => {
    const n = addLine(rep.id, path);
    toast(n ? `Saved ${n} move${n > 1 ? 's' : ''}` : 'Already saved');
  };
  const discard = () => {
    setPath(path.slice(0, stored));
    setPly(Math.min(ply, stored));
  };

  const doDeleteMove = () => {
    const target = path.slice(0, ply);
    deleteBranch(rep.id, target);
    setPath(target.slice(0, -1));
    setPly(target.length - 1);
    setConfirmDelete(null);
    toast('Move deleted');
  };

  const exportPgn = () => {
    const blob = new Blob([toPgn(rep)], { type: 'application/x-chess-pgn' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${rep.name.replace(/[^\w\- ]+/g, '').trim() || 'repertoire'}.pgn`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const selectPath = (p: string[]) => {
    // Extend the selection along the main line so the move list shows context.
    let n = findNode(rep.root, p);
    const ext = [...p];
    while (n && n.children[0]) {
      ext.push(n.children[0].san);
      n = n.children[0];
    }
    setPath(ext);
    setPly(p.length);
  };

  const subtreeSize = currentNode ? countMoves(currentNode) : 0;
  const empty = rep.root.children.length === 0;

  return (
    <>
      <div className="rep-header card tight">
        <div className="grow">
          {renaming ? (
            <form
              className="row-gap"
              onSubmit={(e) => {
                e.preventDefault();
                renameRepertoire(rep.id, newName);
                setRenaming(false);
              }}
            >
              <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus aria-label="Repertoire name" />
              <Button size="sm" variant="primary" type="submit">
                Save
              </Button>
              <Button size="sm" variant="ghost" type="button" onClick={() => setRenaming(false)}>
                Cancel
              </Button>
            </form>
          ) : (
            <div className="row-gap">
              <h2 className="h3 no-margin">{rep.name}</h2>
              <button className="icon-btn tiny" onClick={() => setRenaming(true)} aria-label="Rename repertoire">
                <Icon name="edit" size={15} />
              </button>
              {rep.example && <Tag tone="muted">Example</Tag>}
            </div>
          )}
          <div className="muted small row-gap">
            <SideBadge side={rep.side} /> {lines.length} lines · {countMoves(rep.root)} moves
          </div>
        </div>
        <div className="btn-row">
          <LinkButton variant="primary" size="sm" icon="target" href={href('/train', { rep: rep.id })}>
            Train
          </LinkButton>
          <Button size="sm" variant="ghost" icon="download" onClick={exportPgn} disabled={empty}>
            Export PGN
          </Button>
          <Button size="sm" variant="ghost" icon="trash" onClick={() => setConfirmDelete('rep')} aria-label="Delete repertoire" />
        </div>
      </div>

      <div className="board-layout">
        <div className="board-col">
          <Board fen={fen} orientation={orientation} movable="both" onMove={onMove} lastMove={lastMoveSquares(shown)} />
          <div className="board-controls">
            <button className="icon-btn" onClick={() => go(0)} aria-label="Go to start">
              <Icon name="first" />
            </button>
            <button className="icon-btn" onClick={() => go(ply - 1)} aria-label="Previous move">
              <Icon name="left" />
            </button>
            <button className="icon-btn" onClick={() => go(ply + 1)} aria-label="Next move">
              <Icon name="right" />
            </button>
            <button className="icon-btn" onClick={() => go(path.length)} aria-label="Go to last move">
              <Icon name="last" />
            </button>
            <span className="grow" />
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board" title="Flip board (F)">
              <Icon name="flip" />
            </button>
          </div>

          <div className="card tight">
            <div className="panel-head">
              <h3>Move tree</h3>
              <span className="muted small">Click a move to jump to it</span>
            </div>
            {empty ? (
              <p className="muted small">
                Empty so far. Play your first move on the board, then press <strong>Save line</strong>.
              </p>
            ) : (
              <Tree rep={rep} active={shown} onSelect={selectPath} />
            )}
          </div>
        </div>

        <div className="side-col">
          <div className="card tight">
            <div className="position-name">
              <div>
                <div className="kicker">{yourTurn ? 'Your move' : `${sideName(toMove)} to move`}</div>
                <strong>{name || (shown.length ? formatLine(shown.slice(-6), Math.max(0, shown.length - 6)) : 'Starting position')}</strong>
              </div>
            </div>
            <MoveList
              sans={path}
              ply={ply}
              onSelect={go}
              classFor={(i) => (i >= stored ? 'draft' : undefined)}
              emptyText="Play a move on the board, or pick one from the candidate moves below."
            />
            {drafts > 0 && (
              <div className="draft-bar">
                <div>
                  <strong>
                    {drafts} unsaved move{drafts > 1 ? 's' : ''}
                  </strong>
                  <div className="muted small">Dashed moves are not in your repertoire yet.</div>
                </div>
                <div className="btn-row">
                  <Button size="sm" variant="ghost" onClick={discard}>
                    Discard
                  </Button>
                  <Button size="sm" variant="primary" icon="check" onClick={save}>
                    Save line
                  </Button>
                </div>
              </div>
            )}
          </div>

          {node && (
            <div className="card tight">
              <div className="panel-head">
                <h3>{yourTurn ? 'Your moves here' : 'Opponent replies you’ve prepared'}</h3>
              </div>
              {children.length === 0 ? (
                <p className="muted small">
                  {yourTurn
                    ? 'No move saved for you here yet. Pick a candidate below or play one on the board.'
                    : 'You haven’t prepared for any reply here. Add the replies you expect most often – the table below shows what strong players choose.'}
                </p>
              ) : (
                <div className="chips">
                  {children.map((c, i) => (
                    <span key={c.san} className="chip-group">
                      <button className="chip strong" onClick={() => play(c.san)}>
                        {c.san}
                        {i === 0 && children.length > 1 && <span className="muted small"> main</span>}
                      </button>
                      {i > 0 && (
                        <button className="chip ghost" title="Make this the main line" onClick={() => promoteBranch(rep.id, [...shown, c.san])}>
                          <Icon name="up" size={13} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
              {yourTurn && children.length > 1 && (
                <p className="muted small">You have {children.length} moves here. Training accepts any of them.</p>
              )}
            </div>
          )}

          {currentNode && (
            <div className="card tight">
              <div className="panel-head">
                <h3>Note on {formatLine([shown[ply - 1]], ply - 1)}</h3>
                <Button size="sm" variant="ghost" icon="trash" onClick={() => setConfirmDelete('move')}>
                  Delete move
                </Button>
              </div>
              <textarea
                className="input"
                rows={3}
                value={note}
                placeholder="Why do you play this? Notes appear while you train."
                onChange={(e) => setNote(e.target.value)}
                onBlur={() => note !== (currentNode.comment ?? '') && setComment(rep.id, shown, note)}
              />
            </div>
          )}

          <div className="card tight">
            <ExplorerPanel fen={fen} onPlay={play} repMoves={new Set(children.map((c) => c.san))} />
          </div>
        </div>
      </div>

      {confirmDelete === 'move' && currentNode && (
        <Modal
          title="Delete move?"
          onClose={() => setConfirmDelete(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
                Cancel
              </Button>
              <Button variant="danger" icon="trash" onClick={doDeleteMove}>
                Delete
              </Button>
            </>
          }
        >
          <p>
            This removes <strong className="mono">{formatLine([shown[ply - 1]], ply - 1)}</strong>
            {subtreeSize > 0 ? ` and the ${subtreeSize} move${subtreeSize > 1 ? 's' : ''} that follow it` : ''} from “{rep.name}”,
            along with their training progress. This can’t be undone.
          </p>
        </Modal>
      )}
      {confirmDelete === 'rep' && (
        <Modal
          title="Delete repertoire?"
          onClose={() => setConfirmDelete(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                icon="trash"
                onClick={() => {
                  deleteRepertoire(rep.id);
                  setConfirmDelete(null);
                  toast(`Deleted “${rep.name}”`);
                  navigate('/repertoire');
                }}
              >
                Delete repertoire
              </Button>
            </>
          }
        >
          <p>
            “{rep.name}” has {lines.length} lines. Deleting it also removes its training history. This can’t be undone – you
            may want to export it as PGN first.
          </p>
        </Modal>
      )}
    </>
  );
}

/* ---------------------------------------------------------------------- */

function Tree({ rep, active, onSelect }: { rep: Repertoire; active: string[]; onSelect: (p: string[]) => void }) {
  const activeKey = active.join(' ');
  const moveEl = (n: RepNode, path: string[], ply: number, forceNum: boolean) => {
    const key = path.join(' ');
    const num = ply % 2 === 0 ? `${ply / 2 + 1}.` : forceNum ? `${Math.floor(ply / 2) + 1}…` : '';
    const leaf = !n.children.length;
    const missingReply = leaf && sideAtPly(ply + 1) === rep.side;
    return (
      <span key={key} className="tmove-wrap">
        <button className={`tmove ${key === activeKey ? 'active' : ''} ${n.comment ? 'has-note' : ''}`} onClick={() => onSelect(path)} title={n.comment}>
          {num && <span className="tnum">{num}</span>}
          {n.san}
        </button>
        {missingReply && (
          <span className="tmissing" title={`Line ends after ${sideName(sideAtPly(ply))}’s move – add your reply`}>
            your move?
          </span>
        )}
      </span>
    );
  };
  const render = (parent: RepNode, parentPath: string[], ply: number, forceNum: boolean): ReactNode[] => {
    if (!parent.children.length) return [];
    const [main, ...alts] = parent.children;
    const mainPath = [...parentPath, main.san];
    const out: ReactNode[] = [moveEl(main, mainPath, ply, forceNum)];
    for (const a of alts) {
      const ap = [...parentPath, a.san];
      out.push(
        <div key={'v' + ap.join(' ')} className="tvar">
          {moveEl(a, ap, ply, true)}
          {render(a, ap, ply + 1, false)}
        </div>,
      );
    }
    out.push(...render(main, mainPath, ply + 1, alts.length > 0));
    return out;
  };
  return <div className="tree">{render(rep.root, [], 0, false)}</div>;
}

