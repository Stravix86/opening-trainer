import { PgnImportDialog } from './Studies';
import { ClearDataDialog } from '../components/ClearDataDialog';
import { BoardTitle, BoardTop, MoveStrip } from '../components/BoardTop';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { guessStudyName, isStandardStart, parsePgn, type PgnChapter } from '../lib/pgn';
import { Board } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { ExplorerPanel } from '../components/ExplorerPanel';
import { Button, EmptyState, Icon, LinkButton, Menu, Modal, SideBadge, Spinner, Tag, toast } from '../components/ui';
import { sourceLabel, useExplorerSource } from '../lib/explorer';
import { freqLabel, pctText, useLineFrequencies } from '../lib/frequency';
import { fenAfter, formatLine, lastMoveSquares, sideAtPly, sideName, tryMove, turnOf, type Side } from '../lib/chess';
import { nameLine, positionName } from '../lib/libraryIndex';
import { href, movesParam, navigate, parseMovesParam, useRoute } from '../lib/router';
import {
  addLine,
  allLines,
  countMoves,
  createRepertoire,
  deleteBranch,
  deleteRepertoire,
  findNode,
  mergeTree,
  promoteBranch,
  renameRepertoire,
  isReviewDue,
  mastery,
  MASTERY_LABEL,
  setComment,
  setRepFolder,
  storedPrefix,
  trainKey,
  useStore,
  type Mastery,
  type RepNode,
  type Repertoire,
} from '../lib/store';

type RepStats = { lines: number; moves: number; due: number; m: Record<Mastery, number> };

function useRepStats(reps: Repertoire[]) {
  const training = useStore((s) => s.training);
  return useMemo(() => {
    const out: Record<string, RepStats> = {};
    for (const r of reps) {
      const ls = allLines(r.root);
      const m: Record<Mastery, number> = { known: 0, learning: 0, struggling: 0, new: 0 };
      let due = 0;
      for (const l of ls) {
        const p = training[trainKey(r.id, l)];
        m[mastery(p)]++;
        if (isReviewDue(p)) due++;
      }
      out[r.id] = { lines: ls.length, moves: countMoves(r.root), due, m };
    }
    return out;
  }, [reps, training]);
}

const SEGS: Mastery[] = ['known', 'learning', 'struggling', 'new'];

function MasteryBar({ m }: { m: Record<Mastery, number> }) {
  const total = SEGS.reduce((a, k) => a + m[k], 0);
  if (!total) return <div className="stackbar empty" />;
  return (
    <div className="stackbar" aria-label={SEGS.map((k) => `${MASTERY_LABEL[k]}: ${m[k]}`).join(', ')}>
      {SEGS.map((k) => m[k] > 0 && <span key={k} className={`sb-seg m-${k}`} style={{ flexGrow: m[k] }} title={`${MASTERY_LABEL[k]}: ${m[k]}`} />)}
    </div>
  );
}

/** The first moves of the main line, e.g. "1.e4 e5 2.Nf3 Nc6". */
function mainLine(root: RepNode, max = 6): string[] {
  const out: string[] = [];
  let n = root;
  while (n.children[0] && out.length < max) {
    n = n.children[0];
    out.push(n.san);
  }
  return out;
}

export function RepertoirePage({ id }: { id?: string }) {
  const reps = useStore((s) => s.repertoires);
  const route = useRoute();
  const [creating, setCreating] = useState<null | { side: Side; folder?: string }>(null);
  const [importing, setImporting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const rep = id ? reps.find((r) => r.id === id) : undefined;

  if (id)
    return (
      <div className="page rep-page">
        {rep ? (
          <Builder key={rep.id} rep={rep} />
        ) : (
          <EmptyState icon="tree" title="Repertoire not found" action={<LinkButton href="#/repertoire">Show my repertoires</LinkButton>}>
            It may have been deleted.
          </EmptyState>
        )}
      </div>
    );

  const folderParam = route.query.get('folder') ?? '';
  const [fSide, ...fRest] = folderParam.split('/');
  const folder = fSide === 'w' || fSide === 'b' ? { side: fSide as Side, name: fRest.join('/') } : null;

  return (
    <div className="page rep-page rep-home">
      <div className="page-head">
        <div>
          {folder ? (
            <nav className="crumbs">
              <a href="#/repertoire">Repertoire</a>
              <Icon name="right" size={14} />
              <span>{sideName(folder.side)}</span>
              <Icon name="right" size={14} />
              <span>{folder.name}</span>
            </nav>
          ) : null}
          <h1>{folder ? folder.name : 'Repertoire'}</h1>
          <p className="lead">
            {folder
              ? `A folder in your ${sideName(folder.side)} repertoires.`
              : 'The openings you play, sorted into folders. Open a repertoire to see its moves on the board and add new ones.'}
          </p>
        </div>
        <div className="btn-row">
          {!folder && reps.length > 0 && (
            <Button variant="ghost" icon="trash" onClick={() => setClearing(true)}>
              Start afresh
            </Button>
          )}
          <Button icon="download" onClick={() => setImporting(true)}>
            Import PGN
          </Button>
          <Button variant="primary" icon="plus" onClick={() => setCreating(folder ? { side: folder.side, folder: folder.name } : { side: 'w' })}>
            New repertoire
          </Button>
        </div>
      </div>

      {reps.length === 0 ? (
        <RepWelcome onCreate={(side) => setCreating({ side })} />
      ) : folder ? (
        <FolderView side={folder.side} name={folder.name} reps={reps} onNew={() => setCreating({ side: folder.side, folder: folder.name })} />
      ) : (
        <Overview reps={reps} onNew={(side) => setCreating({ side })} />
      )}

      {creating && <NewRepertoireDialog initial={creating} onClose={() => setCreating(null)} />}
      {importing && <PgnImportDialog mode="repertoire" onClose={() => setImporting(false)} />}
      {clearing && <ClearDataDialog onClose={() => setClearing(false)} />}
    </div>
  );
}

function RepWelcome({ onCreate }: { onCreate: (side: Side) => void }) {
  return (
    <div className="card rep-welcome">
      <h2 className="h3">Build your first repertoire</h2>
      <p className="muted">A repertoire is the set of moves you plan to play. Most players keep one for White and one or two for Black.</p>
      <ol className="steps-list">
        <li>
          <strong>Create a repertoire</strong> for White or Black – or add lines straight from any lesson.
        </li>
        <li>
          <strong>Play the moves</strong> on the board for both sides, then press <em>Save line</em>.
        </li>
        <li>
          <strong>Train</strong> it: you play your moves from memory, a few lines a day.
        </li>
      </ol>
      <div className="btn-row">
        <Button variant="primary" icon="plus" onClick={() => onCreate('w')}>
          New White repertoire
        </Button>
        <Button icon="plus" onClick={() => onCreate('b')}>
          New Black repertoire
        </Button>
        <LinkButton variant="ghost" href="#/library" icon="book">
          Start from an opening lesson
        </LinkButton>
      </div>
    </div>
  );
}

function Overview({ reps, onNew }: { reps: Repertoire[]; onNew: (side: Side) => void }) {
  const stats = useRepStats(reps);
  const total = reps.reduce(
    (a, r) => ({ lines: a.lines + stats[r.id].lines, due: a.due + stats[r.id].due }),
    { lines: 0, due: 0 },
  );
  return (
    <>
      <div className="rep-summary card tight">
        <div className="rsum-stats">
          <div>
            <span className="big-num">{reps.length}</span>
            <span className="muted small"> repertoire{reps.length === 1 ? '' : 's'}</span>
          </div>
          <div>
            <span className="big-num">{total.lines}</span>
            <span className="muted small"> lines</span>
          </div>
          <div>
            <span className={`big-num ${total.due ? 'due' : ''}`}>{total.due}</span>
            <span className="muted small"> due for review</span>
          </div>
        </div>
        {(total.due > 0 || reps.some((r) => stats[r.id].m.new > 0)) && (
          <LinkButton variant="primary" icon="target" href="#/train/lines">
            {total.due > 0 ? 'Train due lines' : 'Start training'}
          </LinkButton>
        )}
      </div>

      <div className="rep-sides">
      {(['w', 'b'] as Side[]).map((side) => {
        const list = reps.filter((r) => r.side === side);
        const folders = [...new Set(list.map((r) => r.folder).filter((f): f is string => !!f))].sort((x, y) => x.localeCompare(y));
        const loose = list.filter((r) => !r.folder);
        return (
          <section key={side} className="rep-side">
            <div className="rep-side-head">
              <h2 className="rep-side-title">
                <span className={`rf-icon side-${side}`}>
                  <Icon name="folder-open" size={20} />
                </span>
                {sideName(side)}
                <span className="muted small">
                  {list.length} repertoire{list.length === 1 ? '' : 's'}
                </span>
              </h2>
              <Button size="sm" variant="ghost" icon="plus" onClick={() => onNew(side)}>
                New
              </Button>
            </div>
            {list.length === 0 ? (
              <button className="rep-empty-tile" onClick={() => onNew(side)}>
                <Icon name="plus" size={18} /> Create your first {sideName(side)} repertoire
              </button>
            ) : (
              <div className="rep-grid one">
                {folders.map((f) => {
                  const inside = list.filter((r) => r.folder === f);
                  const lines = inside.reduce((a, r) => a + stats[r.id].lines, 0);
                  const due = inside.reduce((a, r) => a + stats[r.id].due, 0);
                  return (
                    <a key={f} className="rep-tile folder" href={href('/repertoire', { folder: `${side}/${f}` })}>
                      <span className={`rf-icon big side-${side}`}>
                        <Icon name="folder" size={26} />
                      </span>
                      <span className="rt-body">
                        <span className="rt-name clamp-1">{f}</span>
                        <span className="muted small">
                          {inside.length} repertoire{inside.length === 1 ? '' : 's'} · {lines} lines
                        </span>
                      </span>
                      {due > 0 && <span className="rb-due">{due} due</span>}
                      <Icon name="right" size={16} className="muted" />
                    </a>
                  );
                })}
                {loose.map((r) => (
                  <RepTile key={r.id} rep={r} s={stats[r.id]} />
                ))}
              </div>
            )}
          </section>
        );
      })}
      </div>
    </>
  );
}

function FolderView({ side, name, reps, onNew }: { side: Side; name: string; reps: Repertoire[]; onNew: () => void }) {
  const inside = reps.filter((r) => r.side === side && r.folder === name);
  const stats = useRepStats(inside);
  return (
    <>
      {inside.length === 0 ? (
        <EmptyState icon="folder" title="This folder is empty" action={<LinkButton href="#/repertoire">Back to all repertoires</LinkButton>}>
          Move a repertoire here with its ⋯ menu, or create a new one.
        </EmptyState>
      ) : (
        <div className="rep-grid">
          {inside.map((r) => (
            <RepTile key={r.id} rep={r} s={stats[r.id]} />
          ))}
          <button className="rep-empty-tile" onClick={onNew}>
            <Icon name="plus" size={18} /> New repertoire in {name}
          </button>
        </div>
      )}
      <LinkButton variant="ghost" icon="left" href="#/repertoire">
        All repertoires
      </LinkButton>
    </>
  );
}

function RepTile({ rep, s }: { rep: Repertoire; s: RepStats }) {
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const first = mainLine(rep.root);
  return (
    <div className="rep-tile card-tile">
      <a className="rt-link" href={`#/repertoire/${rep.id}`} aria-label={`Open ${rep.name}`} />
      <div className="rt-top">
        <span className={`rf-icon side-${rep.side}`}>
          <Icon name="file" size={18} />
        </span>
        <span className="rt-name clamp-1">{rep.name}</span>
        {rep.example && <Tag tone="muted">Example</Tag>}
        <span className="rt-actions">
          <Menu
            items={[
              { label: 'Rename or move to folder', icon: 'folder', onClick: () => setRenaming(true) },
              { label: 'Export PGN', icon: 'download', onClick: () => exportPgn(rep), disabled: !s.lines },
              { label: 'Delete repertoire', icon: 'trash', danger: true, onClick: () => setDeleting(true) },
            ]}
          />
        </span>
      </div>
      <span className="rt-moves mono clamp-1">{first.length ? formatLine(first, 0) + (s.moves > first.length ? ' …' : '') : 'No moves yet – open it to add some'}</span>
      <div className="rt-bottom">
        <div className="rt-progress">
          <span className="small">
            {s.lines} line{s.lines === 1 ? '' : 's'}
            {s.due > 0 ? (
              <strong className="rh-due"> · {s.due} to review</strong>
            ) : s.m.new > 0 ? (
              <span className="muted"> · {s.m.new === s.lines ? 'not trained yet' : `${s.m.new} not trained yet`}</span>
            ) : s.lines > 0 ? (
              <span className="muted"> · all reviewed</span>
            ) : null}
          </span>
          <MasteryBar m={s.m} />
        </div>
        <span className="rt-actions">
          {s.lines > 0 && (
            <LinkButton size="sm" variant={s.due ? 'primary' : 'secondary'} icon="target" href={href('/train/lines', { rep: rep.id })}>
              Train
            </LinkButton>
          )}
        </span>
      </div>
      {renaming && <RenameDialog rep={rep} onClose={() => setRenaming(false)} />}
      {deleting && <DeleteRepDialog rep={rep} lines={s.lines} onClose={() => setDeleting(false)} />}
    </div>
  );
}

function DeleteRepDialog({ rep, lines, onClose }: { rep: Repertoire; lines: number; onClose: () => void }) {
  return (
    <Modal
      title="Delete repertoire?"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            icon="trash"
            onClick={() => {
              deleteRepertoire(rep.id);
              onClose();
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
        “{rep.name}” has {lines} lines. Deleting it also removes its training history. This can’t be undone – you may want to
        export it as PGN first.
      </p>
    </Modal>
  );
}

function exportPgn(rep: Repertoire) {
  const blob = new Blob([toPgn(rep)], { type: 'application/x-chess-pgn' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${rep.name.replace(/[^\w\- ]+/g, '').trim() || 'repertoire'}.pgn`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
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

/** A name for a repertoire made from a PGN: its own title if it has one, else the opening it starts with. */
function pgnRepName(chs: PgnChapter[], fileName: string): string {
  const h = chs[0].headers ?? {};
  if (fileName || h.StudyName || (h.Event && h.Event !== '?')) return guessStudyName(chs, fileName || undefined);
  const sans: string[] = [];
  for (let n = chs[0].root.children[0]; n; n = n.children[0]) sans.push(n.san);
  const named = nameLine(sans);
  return named ? (named.variation ? `${named.opening.name}: ${named.variation.name}` : named.opening.name) : '';
}

function NewRepertoireDialog({ initial, onClose }: { initial: { side: Side; folder?: string }; onClose: () => void }) {
  const [side, setSide] = useState<Side>(initial.side);
  const [name, setName] = useState('');
  const [folder, setFolder] = useState(initial.folder ?? '');
  // Optional: start the repertoire with the moves from a PGN.
  const [pgnOpen, setPgnOpen] = useState(false);
  const [pgn, setPgn] = useState('');
  const [fileName, setFileName] = useState('');
  const [pgnError, setPgnError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const readPgn = (): PgnChapter[] | null => {
    if (!pgn.trim()) return [];
    const chs = parsePgn(pgn).filter((c) => c.moveCount > 0 && isStandardStart(c.fen));
    if (!chs.length) {
      setPgnError('No moves from the starting position found in that PGN.');
      return null;
    }
    return chs;
  };
  const readFile = async (f: File) => {
    setPgnError(null);
    if (f.size > 4_000_000) {
      setPgnError('That file is over 4 MB – too large to keep in the browser.');
      return;
    }
    setPgn(await f.text());
    setFileName(f.name);
  };
  const create = () => {
    const chs = readPgn();
    if (!chs) return;
    const fallback = chs.length ? pgnRepName(chs, fileName) : '';
    const r = createRepertoire(name.trim() || fallback || `My ${sideName(side)} repertoire`, side);
    if (folder.trim()) setRepFolder(r.id, folder);
    let added = 0;
    for (const c of chs) added += mergeTree(r.id, c.root);
    if (chs.length) toast(`Added ${added} moves from the PGN`);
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
      {!pgnOpen ? (
        <button type="button" className="linkish new-rep-pgn-toggle" onClick={() => setPgnOpen(true)}>
          <Icon name="download" size={16} /> Start from a PGN (optional)
        </button>
      ) : (
        <div className="field new-rep-pgn">
          <label htmlFor="rep-pgn">Start from a PGN</label>
          <div className="btn-row">
            <Button icon="download" onClick={() => fileRef.current?.click()}>
              {fileName ? 'Choose another file' : 'Choose a .pgn file'}
            </Button>
            {fileName && <span className="muted small">{fileName}</span>}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".pgn,.txt,application/x-chess-pgn,text/plain"
            hidden
            onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])}
          />
          <textarea
            id="rep-pgn"
            className="input textarea mono"
            rows={5}
            value={pgn}
            onChange={(e) => {
              setPgn(e.target.value);
              setFileName('');
              setPgnError(null);
            }}
            placeholder={'…or paste it here, e.g. 1. e4 e5 2. Nf3 Nc6 (2... d6) 3. Bb5'}
          />
          {pgnError ? (
            <p className="small new-rep-pgn-error">{pgnError}</p>
          ) : (
            <p className="muted xsmall">All moves and side lines are added. You can keep adding to the repertoire afterwards.</p>
          )}
        </div>
      )}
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
  // ?line=e4,e5,… opens the editor at that position (e.g. "Edit in my repertoire" from a lesson).
  const [initialLine] = useState(() => parseMovesParam(new URLSearchParams(location.hash.split('?')[1] ?? '').get('line')));
  const [path, setPath] = useState<string[]>(initialLine);
  const [ply, setPly] = useState(initialLine.length);
  const [orientation, setOrientation] = useState<Side>(rep.side);
  const [confirmDelete, setConfirmDelete] = useState<null | 'move' | 'rep'>(null);
  const [renaming, setRenaming] = useState(false);
  const [tab, setTab] = useState<'moves' | 'lines'>('moves');
  const [linesView, setLinesView] = useState<'list' | 'tree'>('list');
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

  // Where to add & save moves – right under the board on phones, at the top of the panel on wide screens.
  const saveUi = (where: string) =>
    drafts > 0 ? (
            <div className={`draft-bar save-bar ${where}`} role="status">
              <div className="sb-text">
                <strong>
                  {drafts} new move{drafts > 1 ? 's' : ''} – not saved yet
                </strong>
                <span className="mono small clamp-1">{formatLine(path.slice(stored), stored)}</span>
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
          ) : (
            <p className={`edit-hint ${where}`}>
              <Icon name="edit" size={15} />
              <span>
                Play moves on the board to add them, then <strong>Save line</strong>.
              </span>
            </p>
          );

  const subtreeSize = currentNode ? countMoves(currentNode) : 0;
  const empty = rep.root.children.length === 0;

  const due = lines.filter((l) => isReviewDue(training[trainKey(rep.id, l)])).length;
  const TABS: [typeof tab, string][] = [
    ['moves', 'Moves here'],
    ['lines', `All lines · ${lines.length}`],
  ];

  return (
    <>
      <nav className="crumbs">
        <a href="#/repertoire">Repertoire</a>
        <Icon name="right" size={14} />
        {rep.folder ? (
          <a href={href('/repertoire', { folder: `${rep.side}/${rep.folder}` })}>
            {sideName(rep.side)} / {rep.folder}
          </a>
        ) : (
          <span>{sideName(rep.side)}</span>
        )}
        <Icon name="right" size={14} />
        <span className="clamp-1">{rep.name}</span>
      </nav>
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
              {lines.length} {lines.length === 1 ? 'line' : 'lines'} · {countMoves(rep.root)} moves
              {due > 0 && <strong className="rh-due"> · {due} due</strong>}
            </span>
          </div>
        </div>
        <div className="rh-actions">
          <LinkButton variant="primary" size="sm" icon="target" href={href('/train/lines', { rep: rep.id })}>
            Train
          </LinkButton>
          <Menu
            items={[
              { label: 'Rename or move to folder', icon: 'folder', onClick: () => setRenaming(true) },
              { label: 'Export PGN', icon: 'download', onClick: () => exportPgn(rep), disabled: empty },
              { label: 'Delete repertoire', icon: 'trash', danger: true, onClick: () => setConfirmDelete('rep') },
            ]}
          />
        </div>
      </div>

      {empty && (
        <div className="rep-start">
          <Icon name="bulb" size={18} />
          <div>
            <strong>How to fill this repertoire</strong>
            <ol>
              <li>Play the moves on the board – yours and the replies you expect.</li>
              <li>Press <strong>Save line</strong>. Unsaved moves are shown dashed.</li>
              <li>Go back to any move and play a different reply to add a branch. Not sure what to play? Open the <strong>Explorer</strong> tab.</li>
            </ol>
          </div>
        </div>
      )}

      <div className="board-layout">
        <div className="board-col">
          <BoardTop>
            <BoardTitle kicker={yourTurn ? 'Your move' : `${sideName(toMove)} to move`}>
              {name || (shown.length ? formatLine(shown.slice(-6), Math.max(0, shown.length - 6)) : 'Starting position')}
            </BoardTitle>
            <MoveStrip sans={path} ply={ply} onSelect={go} classFor={(i) => (i >= stored ? 'draft' : undefined)} label="Make a move on the board" />
          </BoardTop>
          <Board fen={fen} orientation={orientation} movable="both" onMove={onMove} lastMove={lastMoveSquares(shown)} />
          <div className="board-controls">
            <button className="icon-btn step-btn" onClick={() => go(ply - 1)} aria-label="Previous move">
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={() => go(ply + 1)} aria-label="Next move">
              <Icon name="right" />
            </button>
            <span className="grow" />
            <button className="icon-btn jump-btn jump-first" onClick={() => go(0)} aria-label="Go to start">
              <Icon name="first" />
            </button>
            <button className="icon-btn jump-btn jump-last" onClick={() => go(path.length)} aria-label="Go to last move">
              <Icon name="last" />
            </button>
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board" title="Flip board (F)">
              <Icon name="flip" />
            </button>
          </div>
          {saveUi('where-board')}
        </div>

        <div className="side-col">
          <div className="card tight rep-panel">
            {saveUi('where-panel')}
            <div className="position-name hide-phone">
              <div>
                <div className="kicker">{yourTurn ? 'Your move' : `${sideName(toMove)} to move`}</div>
                <strong>{name || (shown.length ? formatLine(shown.slice(-6), Math.max(0, shown.length - 6)) : 'Starting position')}</strong>
              </div>
            </div>
            {path.length > 0 && <MoveList
              className="hide-phone"
              sans={path}
              ply={ply}
              onSelect={go}
              classFor={(i) => (i >= stored ? 'draft' : undefined)}
            />}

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
                      Play one on the board, or pick one from the list below.
                    </p>
                  ) : (
                    <>
                      <div className="small strong rep-next-title">
                        {yourTurn
                          ? children.length > 1
                            ? `Your ${children.length} moves here`
                            : 'Your move here'
                          : children.length > 1
                            ? `${children.length} opponent replies you’ve prepared`
                            : 'The opponent reply you’ve prepared'}
                      </div>
                      <div className="chips">
                        {children.map((c, i) => (
                          <span key={c.san} className="chip-group">
                            <button className="chip strong" onClick={() => play(c.san)} title="Play this move on the board">
                              {c.san}
                              {i === 0 && children.length > 1 && <span className="muted small"> · main line</span>}
                            </button>
                            {i > 0 && (
                              <button className="chip ghost small" title="Show this move first everywhere" onClick={() => promoteBranch(rep.id, [...shown, c.san])}>
                                Make main
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                      <p className="muted xsmall rep-chip-hint">
                        {yourTurn && children.length > 1 ? 'Training accepts any of them. ' : ''}Tap one to follow it, or play a different move to add a branch.
                      </p>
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
                  <div className="rep-explorer">
                    <ExplorerPanel fen={fen} onPlay={play} repMoves={new Set(children.map((c) => c.san))} title="What players choose here" maxRows={8} />
                  </div>
                </>
              )}
              {tab === 'lines' && !empty && (
                <div className="seg seg-sm rep-lines-view">
                  <button className={linesView === 'list' ? 'active' : ''} onClick={() => setLinesView('list')}>
                    <Icon name="list" size={14} /> List
                  </button>
                  <button className={linesView === 'tree' ? 'active' : ''} onClick={() => setLinesView('tree')}>
                    <Icon name="tree" size={14} /> Tree
                  </button>
                </div>
              )}
              {tab === 'lines' && linesView === 'list' && (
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
              {tab === 'lines' && linesView === 'tree' &&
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
      {confirmDelete === 'rep' && <DeleteRepDialog rep={rep} lines={lines.length} onClose={() => setConfirmDelete(null)} />}
    </>
  );
}

/* ---------------------------------------------------------------------- */

/** Every line in the repertoire as a row: name, moves, how common, progress, practise. */
function LinesList({ rep, lines, active, onPick }: { rep: Repertoire; lines: string[][]; active: string[]; onPick: (l: string[]) => void }) {
  const training = useStore((s) => s.training);
  const [q, setQ] = useState('');
  const [check, setCheck] = useState(false);
  const [byFreq, setByFreq] = useState(false);
  const { src } = useExplorerSource();
  const { freqs, progress, error } = useLineFrequencies(lines, rep.side, src, check);
  const rows = useMemo(() => lines.map((l) => ({ line: l, name: positionName(nameLine(l)), key: l.join(' ') })), [lines]);
  const needle = q.trim().toLowerCase();
  let shown = needle ? rows.filter((r) => r.name.toLowerCase().includes(needle) || r.key.toLowerCase().includes(needle)) : rows;
  if (byFreq) shown = [...shown].sort((x, y) => (freqs[y.key]?.rarest?.share ?? (freqs[y.key] ? 1 : -1)) - (freqs[x.key]?.rarest?.share ?? (freqs[x.key] ? 1 : -1)));
  const cur = active.join(' ');
  const rare = Object.values(freqs).filter((f) => freqLabel(f).label === 'Rare').length;
  if (!lines.length) return <p className="muted small">No saved lines yet.</p>;
  return (
    <div className="rep-lines">
      <div className="freq-bar">
        {!check ? (
          <>
            <span className="small muted">Will you actually meet these lines? Check them against real games.</span>
            <Button size="sm" icon="chart" onClick={() => setCheck(true)}>
              How common are they?
            </Button>
          </>
        ) : progress ? (
          <span className="small muted row-gap">
            <Spinner /> Checking {sourceLabel(src, true)}… {progress.done}/{progress.total} positions
          </span>
        ) : error ? (
          <span className="small">
            Couldn’t finish: {error}{' '}
            <button className="linkish" onClick={() => setCheck(false)}>
              Reset
            </button>
          </span>
        ) : (
          <>
            <span className="small">
              Based on {sourceLabel(src, true)}
              {src.db === 'masters' && (
                <>
                  {' '}(<a href="#/explorer" className="link">connect Lichess</a> to use players at your rating)
                </>
              )}
              .{' '}
              {rare > 0 ? (
                <strong className="warn-text">
                  {rare} line{rare > 1 ? 's contain' : ' contains'} an opponent move played in under 3% of games – you’ll seldom meet {rare > 1 ? 'them' : 'it'}.
                </strong>
              ) : (
                'No line relies on a rare opponent move.'
              )}
            </span>
            <label className="small row-gap">
              <input type="checkbox" checked={byFreq} onChange={(e) => setByFreq(e.target.checked)} /> Most common first
            </label>
          </>
        )}
      </div>
      {lines.length > 6 && (
        <label className="search search-sm">
          <Icon name="search" size={15} />
          <input placeholder="Filter by name or move…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter lines" />
        </label>
      )}
      {shown.map((r) => {
        const m = mastery(training[trainKey(rep.id, r.line)]);
        const f = freqs[r.key];
        const fl = f ? freqLabel(f) : null;
        return (
          <div key={r.key} className={`rl-row ${cur && r.key.startsWith(cur) && cur.length > 0 ? 'on-path' : ''}`}>
            <button className="rl-main" onClick={() => onPick(r.line)} title="Show this line on the board">
              <span className="rl-name clamp-1">{r.name || 'Unnamed line'}</span>
              <span className="rl-moves clamp-1">{formatLine(r.line, 0)}</span>
            </button>
            {fl && f && (
              <span
                className={`freq-pill tone-${fl.tone}`}
                title={
                  (f.rarest
                    ? `The opponent’s least-played move in this line is ${formatLine([f.rarest.san], f.rarest.ply)}, chosen in ${pctText(f.rarest.share)} of games there. `
                    : '') +
                  `Overall, opponents follow the whole line in about ${pctText(f.reach ?? 0)} of games.` +
                  (f.partial ? ' The database runs out of games before the end of the line.' : '')
                }
              >
                {fl.label}
                {f.rarest && fl.tone !== 'good' ? ` · ${formatLine([f.rarest.san], f.rarest.ply)} ${pctText(f.rarest.share)}` : ''}
              </span>
            )}
            <span className={`rl-dot m-${m}`} title={MASTERY_LABEL[m]} />
            <a className="icon-btn" href={href('/train/lines', { rep: rep.id, line: movesParam(r.line) })} aria-label="Practise this line" title="Practise this line">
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

