import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BoardTop, ChapterStrip, EngineStrip, MoveStrip } from '../components/BoardTop';
import { Chess } from 'chess.js';
import { Board, parseShapes } from '../components/Board';
import { useArrowKeys } from '../components/MoveList';
import { EnginePanel } from '../components/EnginePanel';
import { Button, EmptyState, Icon, LinkButton, Modal, SideBadge, Spinner, Tabs, toast } from '../components/ui';
import { formatLine, sideAtPly, sideName, type Side } from '../lib/chess';
import { useFocusMode } from '../lib/focus';
import { SessionBar } from '../components/SessionBar';
import { noteActivity, readResume, writeResume } from '../lib/resume';
import { countNodes, guessStudyName, isStandardStart, NAG_TEXT, parsePgn, type PgnChapter, type PgnNode } from '../lib/pgn';
import { navigate, replaceQuery, useRoute } from '../lib/router';
import { createRepertoire, deleteStudy, mergeTree, renameStudy, saveStudy, uid, useStore, type Study, type StudyChapter } from '../lib/store';

/* =====================================================================
   Import dialog – used for studies and for repertoires
   ===================================================================== */

const LICHESS_STUDY = /lichess\.org\/study\/([A-Za-z0-9]{8})(?:\/([A-Za-z0-9]{8}))?/;

/** A chapter that is a complete game (named players, or a very long main line) rather than opening theory. */
function looksLikeGame(c: PgnChapter | StudyChapter): boolean {
  const named = (k: string) => !!c.headers?.[k] && c.headers[k] !== '?' && !/^lichess/i.test(c.headers[k]);
  let plies = 0;
  for (let n = c.root; n.children[0]; n = n.children[0]) plies++;
  return (named('White') && named('Black')) || plies > 50;
}

async function fetchLichessStudy(url: string): Promise<string> {
  const m = url.match(LICHESS_STUDY);
  if (!m) throw new Error('That doesn’t look like a Lichess study link (lichess.org/study/…).');
  const api = m[2] ? `https://lichess.org/api/study/${m[1]}/${m[2]}.pgn` : `https://lichess.org/api/study/${m[1]}.pgn`;
  let res: Response;
  try {
    res = await fetch(`${api}?comments=true&variations=true&clocks=false&orientation=true`);
  } catch {
    throw new Error('Couldn’t reach Lichess. Check your connection, or export the PGN from Lichess and upload the file.');
  }
  if (res.status === 403)
    throw new Error('Lichess won’t share this study’s moves: it is private, or its author has turned off downloads. You can still read it on Lichess.');
  if (res.status === 404) throw new Error('Lichess says this study doesn’t exist. Check the link.');
  if (!res.ok) throw new Error(`Lichess returned an error (${res.status}). Try again, or upload the PGN file instead.`);
  return res.text();
}

export function PgnImportDialog({
  mode,
  presetChapters,
  presetName,
  presetLink,
  onClose,
}: {
  mode: 'study' | 'repertoire';
  presetChapters?: PgnChapter[] | StudyChapter[];
  presetName?: string;
  /** A Lichess study link to load straight away (used by the free-courses list). */
  presetLink?: string;
  onClose: () => void;
}) {
  const [source, setSource] = useState<'file' | 'paste' | 'lichess'>(presetLink ? 'lichess' : 'file');
  const [text, setText] = useState('');
  const [link, setLink] = useState(presetLink ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chapters, setChapters] = useState<(PgnChapter | StudyChapter)[] | null>(presetChapters ?? null);
  const [name, setName] = useState(presetName ?? '');
  const [picked, setPicked] = useState<Set<number>>(() => new Set((presetChapters ?? []).map((_, i) => i)));
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const load = (pgn: string, fileName?: string, knownName?: string) => {
    setError(null);
    const chs = parsePgn(pgn).filter((c) => c.moveCount > 0 || c.root.comment);
    if (!chs.length) {
      setError('No games or moves found. Is this a PGN file?');
      return;
    }
    setChapters(chs);
    // For a repertoire, leave out whole games – they'd become 40-move "lines" nobody will meet.
    setPicked(new Set(chs.map((c, i) => (mode === 'repertoire' && looksLikeGame(c) ? -1 : i)).filter((i) => i >= 0)));
    setName(knownName || guessStudyName(chs, fileName));
  };
  useEffect(() => {
    if (presetLink && !presetChapters) fromLichess(presetLink);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const readFile = async (f: File) => {
    if (f.size > 4_000_000) {
      setError('That file is over 4 MB – too large to keep in the browser. Split it into smaller studies.');
      return;
    }
    load(await f.text(), f.name);
  };

  const fromLichess = async (url = link) => {
    setBusy(true);
    setError(null);
    try {
      load(await fetchLichessStudy(url.trim()), undefined, presetName);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // ----- step 1: choose source -----
  if (!chapters) {
    return (
      <Modal title={mode === 'study' ? 'Import a PGN study' : 'Import PGN into a repertoire'} onClose={onClose} width={560}>
        <Tabs
          value={source}
          onChange={setSource}
          options={[
            { value: 'file', label: 'Upload file' },
            { value: 'paste', label: 'Paste PGN' },
            { value: 'lichess', label: 'Lichess study link' },
          ]}
        />
        <div className="import-body">
          {source === 'file' && (
            <div
              className={`dropzone ${dragOver ? 'over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files[0];
                if (f) readFile(f);
              }}
              onClick={() => fileRef.current?.click()}
              role="button"
              tabIndex={0}
            >
              <Icon name="download" size={26} />
              <strong>Drop a .pgn file here, or click to choose</strong>
              <span className="muted small">Lichess studies, ChessBase/Chessable exports, single games – all work.</span>
              <input
                ref={fileRef}
                type="file"
                accept=".pgn,.txt,application/x-chess-pgn,text/plain"
                hidden
                onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])}
              />
            </div>
          )}
          {source === 'paste' && (
            <>
              <textarea
                className="input textarea mono"
                rows={9}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={'[Event "My study: Chapter 1"]\n\n1. e4 e5 2. Nf3 { Attack e5 [%cal Gf3e5] } (2. f4 exf4) 2... Nc6 *'}
              />
              <Button variant="primary" disabled={!text.trim()} onClick={() => load(text)}>
                Read PGN
              </Button>
            </>
          )}
          {source === 'lichess' && (
            <>
              <input
                className="input"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://lichess.org/study/abcdEFGH"
                onKeyDown={(e) => e.key === 'Enter' && link.trim() && fromLichess()}
              />
              <p className="muted small">Public or unlisted studies only. Paste a chapter link to import just that chapter.</p>
              <Button variant="primary" disabled={!link.trim() || busy} onClick={() => fromLichess()}>
                {busy ? <Spinner /> : null} Load study
              </Button>
            </>
          )}
          {error && (
            <div className="notice notice-warn small">
              <Icon name="alert" size={16} />
              <div>{error}</div>
            </div>
          )}
          <p className="muted xsmall">
            Comments, variations and Lichess arrows/circles (<span className="mono">[%cal]</span>, <span className="mono">[%csl]</span>) are kept.
            Everything stays in this browser.
          </p>
        </div>
      </Modal>
    );
  }

  // ----- step 2: preview + destination -----
  const sel = chapters.filter((_, i) => picked.has(i));
  const totals = sel.reduce(
    (a, c) => {
      const n = countNodes(c.root);
      return { moves: a.moves + n.moves, comments: a.comments + n.comments, shapes: a.shapes + n.shapes };
    },
    { moves: 0, comments: 0, shapes: 0 },
  );
  const errors = chapters.flatMap((c) => ('errors' in c ? c.errors.map((e) => `${c.name}: ${e}`) : []));

  return (
    <Modal title={mode === 'study' ? 'Save study' : 'Add to a repertoire'} onClose={onClose} width={600}>
      <div className="field">
        <label>{mode === 'study' ? 'Study name' : 'Name (used for a new repertoire)'}</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label>
          Chapters ({sel.length} of {chapters.length} selected)
        </label>
        <div className="chapter-picks">
          {chapters.map((c, i) => {
            const n = countNodes(c.root);
            return (
              <label key={i} className={`radio-row ${picked.has(i) ? 'checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={picked.has(i)}
                  onChange={() => {
                    const p = new Set(picked);
                    if (p.has(i)) p.delete(i);
                    else p.add(i);
                    setPicked(p);
                  }}
                />
                <span className="grow">
                  {c.name}
                  {!isStandardStart(c.fen) && <span className="tag tag-muted">custom position</span>}
                  {mode === 'repertoire' && looksLikeGame(c) && <span className="tag tag-muted">full game</span>}
                </span>
                <span className="muted xsmall nowrap">
                  {n.moves} moves{n.comments ? ` · ${n.comments} notes` : ''}
                  {n.shapes ? ` · ${n.shapes} arrows` : ''}
                </span>
                <SideBadge side={c.orientation} />
              </label>
            );
          })}
        </div>
        <p className="muted small">
          {totals.moves} moves, {totals.comments} comments and {totals.shapes} positions with arrows will be imported.
        </p>
        {mode === 'repertoire' && chapters.some(looksLikeGame) && (
          <p className="muted small">Chapters marked “full game” are left out: a whole game isn’t a line you’ll meet again. Tick them to include them anyway.</p>
        )}
      </div>
      {errors.length > 0 && (
        <details className="notice notice-warn small">
          <summary>
            {errors.length} problem{errors.length > 1 ? 's' : ''} – illegal moves were skipped
          </summary>
          <ul>
            {errors.slice(0, 12).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </details>
      )}
      {mode === 'study' ? (
        <div className="modal-foot inline">
          <Button variant="ghost" onClick={() => (presetChapters ? onClose() : setChapters(null))}>
            Back
          </Button>
          <Button
            variant="primary"
            icon="check"
            disabled={!sel.length}
            onClick={() => {
              const st: Study = {
                id: uid(),
                name: name.trim() || 'Imported study',
                createdAt: Date.now(),
                chapters: sel.map((c) => ({ id: uid(), name: c.name, fen: c.fen, orientation: c.orientation, root: c.root, headers: c.headers })),
              };
              if (!saveStudy(st)) {
                toast('The browser’s storage is full – the study could not be saved.', { tone: 'error' });
                return;
              }
              toast(`Imported “${st.name}” with ${st.chapters.length} chapter${st.chapters.length > 1 ? 's' : ''}`);
              onClose();
              navigate(`/study/${st.id}`);
            }}
          >
            Import study
          </Button>
        </div>
      ) : (
        <RepertoireTarget chapters={sel} name={name} onBack={presetChapters ? onClose : () => setChapters(null)} onDone={onClose} />
      )}
    </Modal>
  );
}

function RepertoireTarget({ chapters, name, onBack, onDone }: { chapters: (PgnChapter | StudyChapter)[]; name: string; onBack: () => void; onDone: () => void }) {
  const reps = useStore((s) => s.repertoires);
  const usable = chapters.filter((c) => isStandardStart(c.fen));
  const skipped = chapters.length - usable.length;
  const [side, setSide] = useState<Side>(usable[0]?.orientation ?? 'w');
  const matching = reps.filter((r) => r.side === side);
  const [target, setTarget] = useState<string>('new');
  const [onlyMain, setOnlyMain] = useState(false);
  const effective = target !== 'new' && !matching.some((r) => r.id === target) ? 'new' : target;

  const save = () => {
    let id = effective;
    let repName = '';
    if (id === 'new') {
      const r = createRepertoire(name.trim() || 'Imported repertoire', side);
      id = r.id;
      repName = r.name;
    } else repName = reps.find((r) => r.id === id)?.name ?? '';
    const mainOnly = (n: PgnNode): PgnNode => ({ ...n, children: n.children.slice(0, 1).map(mainOnly) });
    let added = 0;
    for (const c of usable) added += mergeTree(id, onlyMain ? mainOnly(c.root) : c.root);
    toast(added ? `Added ${added} moves to “${repName}”` : `“${repName}” already had all these moves`, {
      action: { label: 'Open it', href: `#/repertoire/${id}` },
    });
    onDone();
    navigate(`/repertoire/${id}`);
  };

  return (
    <>
      <div className="field">
        <label>Play these lines as</label>
        <div className="seg">
          {(['w', 'b'] as Side[]).map((s) => (
            <button key={s} className={side === s ? 'active' : ''} onClick={() => setSide(s)}>
              <SideBadge side={s} />
            </button>
          ))}
        </div>
        <p className="muted small">In training you’ll be asked for {sideName(side)}’s moves; the other side’s moves are played for you.</p>
      </div>
      <div className="field">
        <label>Repertoire</label>
        <div className="radio-list">
          {matching.map((r) => (
            <label key={r.id} className={`radio-row ${effective === r.id ? 'checked' : ''}`}>
              <input type="radio" name="rep" checked={effective === r.id} onChange={() => setTarget(r.id)} />
              <span className="grow">Merge into “{r.name}”</span>
            </label>
          ))}
          <label className={`radio-row ${effective === 'new' ? 'checked' : ''}`}>
            <input type="radio" name="rep" checked={effective === 'new'} onChange={() => setTarget('new')} />
            <span className="grow">New repertoire “{name.trim() || 'Imported repertoire'}”</span>
          </label>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={onlyMain} onChange={(e) => setOnlyMain(e.target.checked)} />
          <span>Main lines only (skip side variations)</span>
        </label>
      </div>
      {skipped > 0 && (
        <p className="muted small">
          {skipped} chapter{skipped > 1 ? 's start' : ' starts'} from a custom position and can’t go into a repertoire (they stay viewable as a
          study).
        </p>
      )}
      <div className="modal-foot inline">
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
        <Button variant="primary" icon="plus" onClick={save} disabled={!usable.length}>
          Add to repertoire
        </Button>
      </div>
    </>
  );
}

/* =====================================================================
   Studies list
   ===================================================================== */

export function StudiesPage() {
  const studies = useStore((s) => s.studies);
  const [importing, setImporting] = useState(false);
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Studies</h1>
          <p className="lead">Bring in PGNs – a Lichess study, a course export, your own analysis – and replay them with all comments and arrows.</p>
        </div>
        <Button variant="primary" icon="plus" onClick={() => setImporting(true)}>
          Import PGN
        </Button>
      </div>
      {studies.length === 0 ? (
        <EmptyState
          icon="book"
          title="No studies yet"
          action={
            <Button variant="primary" icon="plus" onClick={() => setImporting(true)}>
              Import your first PGN
            </Button>
          }
        >
          Upload a .pgn file, paste PGN text or a Lichess study link. Each game becomes a chapter, with its variations, comments and arrows.
        </EmptyState>
      ) : (
        <div className="study-grid">
          {[...studies]
            .sort((a, b) => b.createdAt - a.createdAt)
            .map((st) => {
              const moves = st.chapters.reduce((a, c) => a + countNodes(c.root).moves, 0);
              return (
                <a key={st.id} className="card study-card" href={`#/study/${st.id}`}>
                  <div className="study-card-icon">
                    <Icon name="book" size={20} />
                  </div>
                  <div className="grow">
                    <strong>{st.name}</strong>
                    <div className="muted small">
                      {st.chapters.length} chapter{st.chapters.length > 1 ? 's' : ''} · {moves} moves
                    </div>
                  </div>
                  <Icon name="right" />
                </a>
              );
            })}
        </div>
      )}
      {importing && <PgnImportDialog mode="study" onClose={() => setImporting(false)} />}
    </div>
  );
}

/* =====================================================================
   Study viewer
   ===================================================================== */

function nodeAt(root: PgnNode, path: number[]): PgnNode {
  let n = root;
  for (const i of path) n = n.children[i] ?? n;
  return n;
}
function sansAt(root: PgnNode, path: number[]): string[] {
  const out: string[] = [];
  let n = root;
  for (const i of path) {
    n = n.children[i];
    if (!n) break;
    out.push(n.san);
  }
  return out;
}

export function StudyPage({ id }: { id?: string }) {
  const study = useStore((s) => s.studies.find((x) => x.id === id));
  const route = useRoute();
  if (!study)
    return (
      <div className="page narrow">
        <EmptyState icon="book" title="Study not found" action={<LinkButton href="#/studies">All studies</LinkButton>}>
          It may have been deleted, or it was imported in another browser.
        </EmptyState>
      </div>
    );
  const chIdx = Math.max(0, Math.min(study.chapters.length - 1, Number(route.query.get('chapter') ?? 0) || 0));
  return <StudyViewer key={study.id + ':' + chIdx} study={study} chIdx={chIdx} />;
}

function StudyViewer({ study, chIdx }: { study: Study; chIdx: number }) {
  const ch = study.chapters[chIdx];
  // Keep your place in the chapter if you leave and come back.
  const pathKey = `study|${study.id}|${chIdx}`;
  const [path, setPath] = useState<number[]>(() => readResume<number[]>(pathKey, 30 * 86400000) ?? []);
  useEffect(() => {
    writeResume(pathKey, path);
    noteActivity({ kind: 'study', title: `Study: ${study.name}`, detail: ch.name, href: location.hash });
  }, [path, pathKey, study.name, ch.name]);
  const [orientation, setOrientation] = useState<Side>(ch.orientation);
  const [adding, setAdding] = useState<null | 'chapter' | 'all'>(null);
  const [engine, setEngine] = useState(false);
  const [renaming, setRenaming] = useState(false);
  // Phones: hide the app bars and put the comment in a bubble right under the board.
  useFocusMode(true);

  const node = nodeAt(ch.root, path);
  const sans = sansAt(ch.root, path);
  const { fen, lastMove } = useMemo(() => {
    const c = new Chess(ch.fen);
    let last: [string, string] | undefined;
    for (const s of sans) {
      const m = c.move(s);
      last = [m.from, m.to];
    }
    return { fen: c.fen(), lastMove: last };
  }, [ch.fen, sans]);
  const startPly = useMemo(() => {
    const parts = ch.fen.split(' ');
    return (Number(parts[5]) - 1) * 2 + (parts[1] === 'b' ? 1 : 0);
  }, [ch.fen]);

  const go = (p: number[]) => setPath(p);
  const next = () => node.children.length && go([...path, 0]);
  const prev = () => go(path.slice(0, -1));
  const first = () => go([]);
  const last = () => {
    const p = [...path];
    let n = node;
    while (n.children.length) {
      p.push(0);
      n = n.children[0];
    }
    go(p);
  };
  useArrowKeys({ next, prev, first, last, flip: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')) });

  // Moves played on the board: follow an existing branch or add a new variation.
  const onMove = (from: string, to: string) => {
    let san: string;
    try {
      san = new Chess(fen).move({ from, to, promotion: 'q' }).san;
    } catch {
      return false;
    }
    const i = node.children.findIndex((c) => c.san === san);
    if (i >= 0) {
      go([...path, i]);
      return true;
    }
    const clone = structuredClone(ch.root) as PgnNode;
    nodeAt(clone, path).children.push({ san, children: [] });
    const newIdx = node.children.length;
    saveStudy({ ...study, chapters: study.chapters.map((c, k) => (k === chIdx ? { ...c, root: clone } : c)) });
    go([...path, newIdx]);
    return true;
  };

  const deleteHere = () => {
    if (!path.length) return;
    const clone = structuredClone(ch.root) as PgnNode;
    const parent = nodeAt(clone, path.slice(0, -1));
    parent.children.splice(path[path.length - 1], 1);
    saveStudy({ ...study, chapters: study.chapters.map((c, k) => (k === chIdx ? { ...c, root: clone } : c)) });
    go(path.slice(0, -1));
  };

  const shapes = parseShapes(node.shapes);
  const comment = node.comment;

  return (
    <div className="page lesson-page study-page">
      <SessionBar title={study.name} detail={ch.name} endHref="#/studies" endLabel="Close study" />
      <div className="board-layout">
        <div className="board-col">
          <BoardTop>
            {study.chapters.length > 1 && (
              <ChapterStrip
                items={study.chapters.map((c) => ({ id: String(c.id), label: c.name }))}
                current={String(ch.id)}
                onPick={(id) => {
                  const i = study.chapters.findIndex((c) => String(c.id) === id);
                  replaceQuery({ chapter: i <= 0 ? undefined : String(i) });
                }}
              />
            )}
            <MoveStrip sans={sans} ply={sans.length} startPly={startPly} onSelect={(p) => go(path.slice(0, p))} />
            <EngineStrip
              fen={fen}
              enabled={engine}
              plyOffset={startPly + sans.length}
              onPlay={(san) => {
                const m = new Chess(fen).move(san);
                onMove(m.from, m.to);
              }}
            />
          </BoardTop>
          <Board fen={fen} orientation={orientation} movable="both" onMove={onMove} lastMove={lastMove} shapes={shapes} />
          <div className="board-controls">
            <button className="icon-btn step-btn" onClick={prev} aria-label="Previous move">
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={next} aria-label="Next move">
              <Icon name="right" />
            </button>
            <span className="grow" />            <button className="icon-btn jump-btn jump-first" onClick={first} aria-label="Start">
              <Icon name="first" />
            </button>
            <button className="icon-btn jump-btn jump-last" onClick={last} aria-label="End of line">
              <Icon name="last" />
            </button>
            <label className="toggle">
              <input type="checkbox" checked={engine} onChange={() => setEngine(!engine)} />
              <span>Engine<span className="hide-narrow"> lines</span></span>
            </label>
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board">
              <Icon name="flip" />
            </button>
          </div>
        </div>
        <div className="side-col">
          <div className="lesson-head">
            <div className="row-gap wrap">
              {renaming ? (
                <input
                  className="input"
                  autoFocus
                  defaultValue={study.name}
                  onBlur={(e) => {
                    renameStudy(study.id, e.target.value);
                    setRenaming(false);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                />
              ) : (
                <h1 className="h2 grow">
                  {study.name}{' '}
                  <button className="icon-btn inline" onClick={() => setRenaming(true)} aria-label="Rename study">
                    <Icon name="edit" size={15} />
                  </button>
                </h1>
              )}
            </div>
            {study.chapters.length > 1 && (
              <select
                className="select hide-phone"
                value={chIdx}
                onChange={(e) => replaceQuery({ chapter: e.target.value === '0' ? undefined : e.target.value })}
                aria-label="Chapter"
              >
                {study.chapters.map((c, i) => (
                  <option key={c.id} value={i}>
                    {i + 1}. {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="lesson-card study-bubble" aria-live="polite">
            {sans.length > 0 ? (
              <div className="explain-move">
                <span className={`dot side-${sideAtPly(startPly + sans.length - 1)}`} />
                {formatLine([sans[sans.length - 1]], startPly + sans.length - 1)}
                {node.nags?.map((n) => NAG_TEXT[n]).filter(Boolean).length ? (
                  <span className="muted small"> {node.nags.map((n) => NAG_TEXT[n]).filter(Boolean).join(' ')}</span>
                ) : null}
              </div>
            ) : (
              <div className="kicker">{ch.name}</div>
            )}
            {comment ? (
              <p className="study-comment">{comment}</p>
            ) : (
              <p className="muted small study-comment">
                {sans.length ? 'No comment on this move – press → for the next one.' : 'Press → or tap a move to start.'}
              </p>
            )}
          </div>

          {engine && (
            <div className="card tight hide-phone">
              <EnginePanel fen={fen} enabled plyOffset={startPly + sans.length} onPlay={(san) => {
                const [from, to] = (() => {
                  const m = new Chess(fen).move(san);
                  return [m.from, m.to];
                })();
                onMove(from, to);
              }} />
            </div>
          )}

          <div className="card tight">
            <div className="panel-head">
              <h3>{ch.name}</h3>
              {path.length > 0 && (
                <Button size="sm" variant="ghost" icon="trash" onClick={deleteHere} title="Delete this move and everything after it">
                  Delete from here
                </Button>
              )}
            </div>
            <StudyTree root={ch.root} startPly={startPly} path={path} onSelect={go} />
          </div>

          <div className="btn-row">
            {isStandardStart(ch.fen) ? (
              <>
                <Button variant="primary" icon="plus" onClick={() => setAdding('chapter')}>
                  Add chapter to repertoire
                </Button>
                {study.chapters.length > 1 && (
                  <Button icon="plus" onClick={() => setAdding('all')}>
                    Add whole study
                  </Button>
                )}
              </>
            ) : (
              <span className="muted small">This chapter starts from a custom position, so it can’t go into a repertoire.</span>
            )}
            <span className="grow" />
            <Button
              variant="ghost"
              icon="trash"
              onClick={() => {
                if (confirm(`Delete the study “${study.name}”? This can’t be undone.`)) {
                  deleteStudy(study.id);
                  navigate('/studies');
                }
              }}
            >
              Delete study
            </Button>
          </div>
          <p className="muted xsmall">Play a move on the board to add your own variation. Arrows and circles come from the PGN.</p>
        </div>
      </div>
      {adding && (
        <PgnImportDialog
          mode="repertoire"
          presetChapters={adding === 'all' ? study.chapters : [ch]}
          presetName={adding === 'all' ? study.name : `${study.name}: ${ch.name}`}
          onClose={() => setAdding(null)}
        />
      )}
    </div>
  );
}

/** Lichess-style move tree: main line inline, side lines indented. */
function StudyTree({ root, startPly, path, onSelect }: { root: PgnNode; startPly: number; path: number[]; onSelect: (p: number[]) => void }) {
  const cur = path.join('.');
  const mv = (n: PgnNode, p: number[], ply: number, forceNum: boolean) => {
    const white = ply % 2 === 0;
    const num = white ? `${Math.floor(ply / 2) + 1}.` : forceNum ? `${Math.floor(ply / 2) + 1}…` : '';
    const key = p.join('.');
    return (
      <button key={'m' + key} className={`tmv ${key === cur ? 'current' : ''}`} onClick={() => onSelect(p)}>
        {num && <span className="tnum">{num}</span>}
        {n.san}
        {n.nags?.map((g) => NAG_TEXT[g]).join('')}
      </button>
    );
  };
  const line = (parent: PgnNode, parentPath: number[], ply: number, force: boolean, depth: number): ReactNode[] => {
    const out: ReactNode[] = [];
    let node = parent;
    let p = parentPath;
    let k = ply;
    let f = force;
    while (node.children.length) {
      const [main, ...alts] = node.children;
      const mainPath = [...p, 0];
      out.push(mv(main, mainPath, k, f));
      f = false;
      if (main.comment) {
        out.push(
          <span key={'c' + mainPath.join('.')} className="tcomment">
            {main.comment}
          </span>,
        );
        f = true;
      }
      alts.forEach((alt, j) => {
        const altPath = [...p, j + 1];
        out.push(
          <span key={'v' + altPath.join('.')} className={`tvar ${depth === 0 ? 'block' : ''}`}>
            {mv(alt, altPath, k, true)}
            {alt.comment && <span className="tcomment">{alt.comment}</span>}
            {line(alt, altPath, k + 1, !!alt.comment, depth + 1)}
          </span>,
        );
        f = true;
      });
      node = main;
      p = mainPath;
      k++;
    }
    return out;
  };
  return (
    <div className="study-tree">
      {root.comment && <span className="tcomment">{root.comment}</span>}
      {line(root, [], startPly, true, 0)}
      {!root.children.length && <span className="muted small">No moves in this chapter.</span>}
    </div>
  );
}
