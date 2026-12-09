import { PgnImportDialog } from './Studies';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { ExplorerPanel } from '../components/ExplorerPanel';
import { Button, EmptyState, Icon, LinkButton, Menu, Modal, SideBadge, Tag, toast } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sideAtPly, sideName, tryMove, turnOf, type Side } from '../lib/chess';
import { nameLine, positionName } from '../lib/libraryIndex';
import { href, movesParam, navigate } from '../lib/router';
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
  isDue,
  mastery,
  MASTERY_LABEL,
  setComment,
  setRepFolder,
  storedPrefix,
  trainKey,
  useStore,
  type RepNode,
  type Repertoire,
} from '../lib/store';

const CLOSED_KEY = 'ot.repFolders.closed';

function useClosedFolders() {
  const [closed, setClosed] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(CLOSED_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const toggle = (k: string) =>
    setClosed((c) => {
      const n = c.includes(k) ? c.filter((x) => x !== k) : [...c, k];
      localStorage.setItem(CLOSED_KEY, JSON.stringify(n));
      return n;
    });
  return [closed, toggle] as const;
}

function useDueCounts(reps: Repertoire[]) {
  const training = useStore((s) => s.training);
  return useMemo(() => {
    const m: Record<string, { lines: number; due: number }> = {};
    for (const r of reps) {
      const ls = allLines(r.root);
      m[r.id] = { lines: ls.length, due: ls.filter((l) => isDue(training[trainKey(r.id, l)])).length };
    }
    return m;
  }, [reps, training]);
}

export function RepertoirePage({ id }: { id?: string }) {
  const reps = useStore((s) => s.repertoires);
  const [creating, setCreating] = useState<null | { side: Side; folder?: string }>(null);
  const [importing, setImporting] = useState(false);
  const [sheet, setSheet] = useState(false);
  const rep = reps.find((r) => r.id === id) ?? (id ? undefined : reps[0]);
  useEffect(() => setSheet(false), [rep?.id]);

  return (
    <div className="page rep-page">
      <div className="page-head compact">
        <div>
          <h1>Repertoire</h1>
          <p className="lead hide-mobile">Your opening choices, sorted into folders. Play moves on the board to add them.</p>
        </div>
        <div className="btn-row">
          <Button icon="download" onClick={() => setImporting(true)}>
            Import PGN
          </Button>
          <Button variant="primary" icon="plus" onClick={() => setCreating({ side: rep?.side ?? 'w' })}>
            New
          </Button>
        </div>
      </div>

      {reps.length === 0 ? (
        <EmptyState
          icon="folder"
          title="You don’t have a repertoire yet"
          action={
            <div className="btn-row center">
              <Button variant="primary" icon="plus" onClick={() => setCreating({ side: 'w' })}>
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
          <aside className="rep-browser-col" aria-label="Your repertoires">
            <RepBrowser reps={reps} current={rep?.id} onNew={(side, folder) => setCreating({ side, folder })} />
          </aside>
          <div className="rep-main">
            {rep && (
              <button className="rep-switcher" onClick={() => setSheet(true)} aria-label="Switch repertoire">
                <Icon name="folder-open" size={18} />
                <span className="rs-text">
                  <span className="rs-path">
                    {sideName(rep.side)}
                    {rep.folder ? ` / ${rep.folder}` : ''}
                  </span>
                  <strong className="clamp-1">{rep.name}</strong>
                </span>
                <span className="rs-count">{reps.length}</span>
                <Icon name="down" size={16} />
              </button>
            )}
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

      {sheet && (
        <Modal title="Your repertoires" onClose={() => setSheet(false)}>
          <RepBrowser
            reps={reps}
            current={rep?.id}
            onOpen={() => setSheet(false)}
            onNew={(side, folder) => {
              setSheet(false);
              setCreating({ side, folder });
            }}
          />
        </Modal>
      )}
      {creating && <NewRepertoireDialog initial={creating} onClose={() => setCreating(null)} />}
      {importing && <PgnImportDialog mode="repertoire" onClose={() => setImporting(false)} />}
    </div>
  );
}

/** File-explorer style list: a White and a Black folder, optional sub-folders, repertoires as files. */
function RepBrowser({ reps, current, onNew, onOpen }: { reps: Repertoire[]; current?: string; onNew: (side: Side, folder?: string) => void; onOpen?: () => void }) {
  const [closed, toggle] = useClosedFolders();
  const counts = useDueCounts(reps);
  const file = (r: Repertoire) => {
    const c = counts[r.id];
    return (
      <a key={r.id} href={`#/repertoire/${r.id}`} className={`rb-file ${current === r.id ? 'active' : ''}`} onClick={onOpen}>
        <Icon name="file" size={16} />
        <span className="rb-name">{r.name}</span>
        {c.due > 0 && (
          <span className="rb-due" title={`${c.due} line${c.due > 1 ? 's' : ''} due for review`}>
            {c.due}
          </span>
        )}
        <span className="rb-count" title={`${c.lines} lines`}>
          {c.lines}
        </span>
      </a>
    );
  };
  return (
    <div className="rep-browser">
      {(['w', 'b'] as Side[]).map((side) => {
        const list = reps.filter((r) => r.side === side);
        const folders = [...new Set(list.map((r) => r.folder).filter((f): f is string => !!f))].sort((x, y) => x.localeCompare(y));
        const loose = list.filter((r) => !r.folder);
        const open = !closed.includes(side);
        const due = list.reduce((a, r) => a + counts[r.id].due, 0);
        return (
          <div key={side} className="rb-group">
            <button className="rb-folder top" onClick={() => toggle(side)} aria-expanded={open}>
              <Icon name={open ? 'down' : 'right'} size={14} />
              <span className={`rb-ficon side-${side}`}>
                <Icon name={open ? 'folder-open' : 'folder'} size={18} />
              </span>
              <span className="rb-name">{sideName(side)}</span>
              {!open && due > 0 && <span className="rb-due">{due}</span>}
              <span className="rb-count">{list.length}</span>
            </button>
            {open && (
              <div className="rb-children">
                {folders.map((f) => {
                  const k = `${side}/${f}`;
                  const fo = !closed.includes(k);
                  const inside = list.filter((r) => r.folder === f);
                  return (
                    <div key={k}>
                      <button className="rb-folder" onClick={() => toggle(k)} aria-expanded={fo}>
                        <Icon name={fo ? 'down' : 'right'} size={13} />
                        <span className="rb-ficon">
                          <Icon name={fo ? 'folder-open' : 'folder'} size={16} />
                        </span>
                        <span className="rb-name">{f}</span>
                        <span className="rb-count">{inside.length}</span>
                      </button>
                      {fo && (
                        <div className="rb-children">
                          {inside.map(file)}
                          <button className="rb-file ghost" onClick={() => onNew(side, f)}>
                            <Icon name="plus" size={15} /> New in {f}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {loose.map(file)}
                <button className="rb-file ghost" onClick={() => onNew(side)}>
                  <Icon name="plus" size={15} /> New {sideName(side)} repertoire
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function FolderField({ side, value, onChange, id }: { side: Side; value: string; onChange: (v: string) => void; id: string }) {
  const reps = useStore((s) => s.repertoires);
  const folders = [...new Set(reps.filter((r) => r.side === side && r.folder).map((r) => r.folder!))];
  return (
    <div className="field">
      <label htmlFor={id}>
        Folder <span className="muted">(optional)</span>
      </label>
      <input
        id={id}
        className="input"
        list={`${id}-list`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`Inside “${sideName(side)}”, e.g. Blitz, vs 1.d4, Main repertoire`}
      />
      <datalist id={`${id}-list`}>
        {folders.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>
      {folders.length > 0 && (
        <div className="chips folder-chips">
          {folders.map((f) => (
            <button key={f} type="button" className={`chip ${value === f ? 'active' : ''}`} onClick={() => onChange(value === f ? '' : f)}>
              <Icon name="folder" size={13} /> {f}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NewRepertoireDialog({ initial, onClose }: { initial: { side: Side; folder?: string }; onClose: () => void }) {
  const [side, setSide] = useState<Side>(initial.side);
  const [name, setName] = useState('');
  const [folder, setFolder] = useState(initial.folder ?? '');
  const create = () => {
    const r = createRepertoire(name || `My ${sideName(side)} repertoire`, side);
    if (folder.trim()) setRepFolder(r.id, folder);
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
          autoFocus
          onChange={(e) => setName(e.target.value)}
          placeholder={side === 'w' ? 'e.g. 1.e4 for White' : 'e.g. Caro–Kann vs 1.e4'}
          onKeyDown={(e) => e.key === 'Enter' && create()}
        />
      </div>
      <FolderField side={side} value={folder} onChange={setFolder} id="rep-folder" />
    </Modal>
  );
}

function RenameDialog({ rep, onClose }: { rep: Repertoire; onClose: () => void }) {
  const [name, setName] = useState(rep.name);
  const [folder, setFolder] = useState(rep.folder ?? '');
  const save = () => {
    renameRepertoire(rep.id, name);
    setRepFolder(rep.id, folder);
    onClose();
    toast('Saved');
  };
  return (
    <Modal
      title="Rename or move"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="ren-name">Name</label>
        <input id="ren-name" className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      </div>
      <FolderField side={rep.side} value={folder} onChange={setFolder} id="ren-folder" />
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
  const [tab, setTab] = useState<'moves' | 'lines' | 'explorer' | 'tree'>('moves');
  const training = useStore((s) => s.training);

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

  const due = lines.filter((l) => isDue(training[trainKey(rep.id, l)])).length;
  const TABS: [typeof tab, string][] = [
    ['moves', 'Moves'],
    ['lines', `Lines ${lines.length}`],
    ['explorer', 'Explorer'],
    ['tree', 'Tree'],
  ];

  return (
    <>
      <div className="rep-header card tight">
        <span className={`rh-icon side-${rep.side}`}>
          <Icon name="file" size={22} />
        </span>
        <div className="rh-text">
          <div className="row-gap">
            <h2 className="h3 no-margin clamp-1">{rep.name}</h2>
            {rep.example && <Tag tone="muted">Example</Tag>}
          </div>
          <div className="muted small rh-meta">
            <SideBadge side={rep.side} />
            {rep.folder && (
              <span className="rh-folder">
                <Icon name="folder" size={13} /> {rep.folder}
              </span>
            )}
            <span>
              {lines.length} lines · {countMoves(rep.root)} moves
              {due > 0 && <strong className="rh-due"> · {due} due</strong>}
            </span>
          </div>
        </div>
        <div className="rh-actions">
          <LinkButton variant="primary" size="sm" icon="target" href={href('/train', { rep: rep.id })}>
            Train
          </LinkButton>
          <Menu
            items={[
              { label: 'Rename or move to folder', icon: 'folder', onClick: () => setRenaming(true) },
              { label: 'Export PGN', icon: 'download', onClick: exportPgn, disabled: empty },
              { label: 'Delete repertoire', icon: 'trash', danger: true, onClick: () => setConfirmDelete('rep') },
            ]}
          />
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
        </div>

        <div className="side-col">
          <div className="card tight rep-panel">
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
              emptyText={empty ? 'Empty so far – play your first move on the board.' : 'Play a move on the board, or pick one below.'}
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

            <div className="tabs rep-tabs" role="tablist">
              {TABS.map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
                  {label}
                </button>
              ))}
            </div>

            <div className="rep-tab-body">
              {tab === 'moves' && (
                <>
                  {!node ? (
                    <p className="muted small">These moves aren’t saved yet. Save the line to add replies here.</p>
                  ) : children.length === 0 ? (
                    <p className="muted small">
                      {yourTurn ? 'No move saved for you here yet. ' : 'No replies prepared here yet. '}
                      Play one on the board, or{' '}
                      <button className="linkish" onClick={() => setTab('explorer')}>
                        see what strong players choose
                      </button>
                      .
                    </p>
                  ) : (
                    <>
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
                      {yourTurn && children.length > 1 && (
                        <p className="muted small">You have {children.length} moves here. Training accepts any of them.</p>
                      )}
                    </>
                  )}
                  {currentNode && (
                    <div className="rep-note">
                      <div className="panel-head">
                        <label htmlFor="rep-note" className="small strong">
                          Note on {formatLine([shown[ply - 1]], ply - 1)}
                        </label>
                        <Button size="sm" variant="ghost" icon="trash" onClick={() => setConfirmDelete('move')}>
                          Delete move
                        </Button>
                      </div>
                      <textarea
                        id="rep-note"
                        className="input"
                        rows={2}
                        value={note}
                        placeholder="Why do you play this? Notes appear while you train."
                        onChange={(e) => setNote(e.target.value)}
                        onBlur={() => note !== (currentNode.comment ?? '') && setComment(rep.id, shown, note)}
                      />
                    </div>
                  )}
                </>
              )}
              {tab === 'lines' && (
                <LinesList
                  rep={rep}
                  lines={lines}
                  active={shown}
                  onPick={(l) => {
                    selectPath(l);
                    setTab('moves');
                  }}
                />
              )}
              {tab === 'explorer' && <ExplorerPanel fen={fen} onPlay={play} repMoves={new Set(children.map((c) => c.san))} />}
              {tab === 'tree' &&
                (empty ? (
                  <p className="muted small">
                    Empty so far. Play your first move on the board, then press <strong>Save line</strong>.
                  </p>
                ) : (
                  <Tree rep={rep} active={shown} onSelect={selectPath} />
                ))}
            </div>
          </div>
        </div>
      </div>

      {renaming && <RenameDialog rep={rep} onClose={() => setRenaming(false)} />}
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

/** Every line in the repertoire as a row: name, moves, progress, practise. */
function LinesList({ rep, lines, active, onPick }: { rep: Repertoire; lines: string[][]; active: string[]; onPick: (l: string[]) => void }) {
  const training = useStore((s) => s.training);
  const [q, setQ] = useState('');
  const rows = useMemo(() => lines.map((l) => ({ line: l, name: positionName(nameLine(l)), key: l.join(' ') })), [lines]);
  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter((r) => r.name.toLowerCase().includes(needle) || r.key.toLowerCase().includes(needle)) : rows;
  const cur = active.join(' ');
  if (!lines.length) return <p className="muted small">No saved lines yet.</p>;
  return (
    <div className="rep-lines">
      {lines.length > 6 && (
        <label className="search search-sm">
          <Icon name="search" size={15} />
          <input placeholder="Filter by name or move…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter lines" />
        </label>
      )}
      {shown.map((r) => {
        const m = mastery(training[trainKey(rep.id, r.line)]);
        return (
          <div key={r.key} className={`rl-row ${cur && r.key.startsWith(cur) && cur.length > 0 ? 'on-path' : ''}`}>
            <button className="rl-main" onClick={() => onPick(r.line)} title="Show this line on the board">
              <span className="rl-name clamp-1">{r.name || 'Unnamed line'}</span>
              <span className="rl-moves clamp-1">{formatLine(r.line, 0)}</span>
            </button>
            <span className={`rl-dot m-${m}`} title={MASTERY_LABEL[m]} />
            <a className="icon-btn" href={href('/train', { rep: rep.id, line: movesParam(r.line) })} aria-label="Practise this line" title="Practise this line">
              <Icon name="target" size={17} />
            </a>
          </div>
        );
      })}
      {shown.length === 0 && <p className="muted small">No line matches “{q}”.</p>}
    </div>
  );
}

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

