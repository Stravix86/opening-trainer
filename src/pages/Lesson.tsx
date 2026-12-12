import { Chess, type Square } from 'chess.js';
import { playSound } from '../lib/sound';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { getOpening } from '../data/openings';
import { getLesson } from '../data/lessons';
import type { Lesson, LessonChapter, LessonStep, Opening } from '../data/types';
import { Board, parseShapes } from '../components/Board';
import { MoveList, useArrowKeys } from '../components/MoveList';
import { DbPicker, ExplorerPanel } from '../components/ExplorerPanel';
import { BoardTop, ChapterStrip, EngineStrip, MoveStrip } from '../components/BoardTop';
import { EnginePanel } from '../components/EnginePanel';
import { AddToRepertoireDialog } from '../components/AddToRepertoire';
import { Button, EmptyState, Icon, LinkButton, Section, SideBadge } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sanSquares, sideAtPly, sideName, tryMove, type Side } from '../lib/chess';
import { formatCount, sourceLabel, useExplorerSource, useMastersBranches, useMastersLine, type BranchOpts } from '../lib/explorer';
import { href, movesParam, navigate, replaceQuery, useRoute } from '../lib/router';
import { markChapter, storedPrefix, useStore, visitChapter } from '../lib/store';
import { SourceList } from './Sources';
import { IfTheyGoWrong } from '../components/IfTheyGoWrong';
import { ModelGameCard } from '../components/ModelGame';
import { trapsFor } from '../data/traps';
import { useFocusMode } from '../lib/focus';
import { SessionBar } from '../components/SessionBar';
import { clearResume, noteActivity, readResume, writeResume } from '../lib/resume';
import { planMarks } from '../lib/planArrows';
import { replyFactor } from '../lib/settings';

const QUIZ_KEY = 'ot.lessonQuiz';
const DEPTH_KEY = 'ot.depth';
const ENGINE_KEY = 'ot.engine';

const readLs = (k: string, d: string) => {
  try {
    return localStorage.getItem(k) ?? d;
  } catch {
    return d;
  }
};
const writeLs = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
};

const NO_CHAPTERS: string[] = [];

export type Depth = 'short' | 'medium' | 'long' | 'deep';
export const DEPTHS: { id: Depth; label: string; hint: string }[] = [
  { id: 'short', label: 'Short', hint: 'Just the main line and its key idea' },
  { id: 'medium', label: 'Medium', hint: 'The full line + 2 replies your opponent often plays' },
  { id: 'long', label: 'Long', hint: 'A longer line + up to 5 common opponent replies' },
  { id: 'deep', label: 'Deep', hint: 'The deepest line + up to 9 common opponent replies' },
];

/**
 * How many of the opponent's other replies each depth teaches, and how far.
 * Each reply line runs to about 80% of the main line's length, so it grows
 * with the depth the learner picked (Medium < Long < Deep).
 */
const BRANCH_BASE: Record<Depth, Omit<BranchOpts, 'endPly'> | null> = {
  short: null,
  medium: { perPoint: 3, maxBranches: 2, minShare: 0.12, minGames: 100, minCont: 8 },
  long: { perPoint: 4, maxBranches: 5, minShare: 0.06, minGames: 50, minCont: 12 },
  deep: { perPoint: 5, maxBranches: 9, minShare: 0.03, minGames: 30, minCont: 16 },
};
function branchOpts(depth: Depth, mainPlies: number): BranchOpts | null {
  const b = BRANCH_BASE[depth];
  return b && { ...b, endPly: Math.round(mainPlies * 0.8), maxPly: mainPlies + 4 };
}

type Step = LessonStep & { games?: number; alt?: boolean };
interface PlayLine {
  id: string;
  label: string;
  detail?: string;
  steps: Step[];
  start: number; // ply where this line starts for the learner
}
const pctText = (x: number) => `${Math.round(x * 100)}%`;

function moveLabel(i: number, san: string) {
  return `${Math.floor(i / 2) + 1}${i % 2 === 0 ? '.' : '…'} ${san}`;
}

/** How many plies of the line to use for a depth (ends on the learner's move where possible). */
function depthCap(depth: Depth, authored: number, available: number, skip: number, user: Side): number {
  let cap: number;
  if (depth === 'short') cap = Math.min(authored, Math.max(skip + 6, 12));
  else if (depth === 'medium') return authored;
  else cap = Math.min(available, depth === 'long' ? Math.max(authored + 8, 30) : Math.max(authored + 16, 44));
  while (cap > skip + 2 && sideAtPly(cap - 1) !== user) cap--;
  return cap;
}

const IDEA_BRUSH = ['green', 'blue', 'yellow'];

export function LessonPage({ id }: { id?: string }) {
  const route = useRoute();
  const opening = id ? getOpening(id) : undefined;
  const lesson = opening ? getLesson(opening.id) : undefined;
  const progress = useStore((s) => (opening ? s.lessons[opening.id] : undefined));
  const wanted = route.query.get('chapter');

  // Pick the chapter once and pin it in the URL, so finishing a chapter never
  // switches to the next one by itself.
  const [initial] = useState(() =>
    lesson
      ? (lesson.chapters.find((c) => c.id === wanted) ?? lesson.chapters.find((c) => !progress?.completed.includes(c.id)) ?? lesson.chapters[0])
          .id
      : undefined,
  );
  useEffect(() => {
    if (lesson && !wanted && initial) replaceQuery({ chapter: initial });
  }, [lesson, wanted, initial]);

  if (!opening || !lesson)
    return (
      <div className="page narrow">
        <EmptyState icon="bulb" title="Lesson not found" action={<LinkButton href="#/library">Browse the library</LinkButton>}>
          This lesson doesn’t exist or the link is out of date.
        </EmptyState>
      </div>
    );

  const chapter = lesson.chapters.find((c) => c.id === (wanted ?? initial)) ?? lesson.chapters[0];
  const idx = lesson.chapters.indexOf(chapter);
  return <ChapterPlayer key={chapter.id} opening={opening} lesson={lesson} chapter={chapter} index={idx} />;
}

type Phase = 'learn' | 'practice';

function ChapterPlayer({ opening, lesson, chapter, index }: { opening: Opening; lesson: Lesson; chapter: LessonChapter; index: number }) {
  const completed = useStore((s) => s.lessons[opening.id]?.completed) ?? NO_CHAPTERS;
  const user = opening.side;
  const chapterSkip = chapter.skip ?? 0;
  const authoredSans = useMemo(() => chapter.steps.map((s) => s.san), [chapter]);
  const Na = authoredSans.length;

  const [depth, setDepthState] = useState<Depth>(() => (readLs(DEPTH_KEY, 'medium') as Depth) || 'medium');
  const wantsExt = depth === 'long' || depth === 'deep';
  const extTarget = depth === 'long' ? Math.max(Na + 8, 30) : Math.max(Na + 16, 44);
  const { src } = useExplorerSource();
  const gamesWord = sourceLabel(src, true); // e.g. "Lichess games (1600–2000)" or "master games"
  const ext = useMastersLine(authoredSans, extTarget - Na, wantsExt, 15, src);

  const allSteps: Step[] = useMemo(
    () => [...chapter.steps, ...(wantsExt ? ext.moves.map((m) => ({ san: m.san, games: m.games })) : [])],
    [chapter, ext.moves, wantsExt],
  );
  const Nmain = depthCap(depth, Na, allSteps.length, chapterSkip, user);
  const mainSteps = useMemo(() => allSteps.slice(0, Nmain), [allSteps, Nmain]);

  // The opponent's other common replies, each followed with master moves.
  const scanSans = useMemo(() => authoredSans.slice(0, Math.min(Na, Nmain) - 1), [authoredSans, Na, Nmain]);
  // Start after the opening's own moves, and skip replies another chapter already teaches.
  const scanFrom = Math.max(chapterSkip, opening.moves.split(' ').length);
  const otherChapters = useMemo(
    () => lesson.chapters.filter((c) => c.id !== chapter.id).map((c) => c.steps.map((x) => x.san).join(' ')),
    [lesson, chapter.id],
  );
  // Based on the target length (stable while the main line's extension loads).
  const bOpts = useMemo(() => branchOpts(depth, wantsExt ? extTarget : Na), [depth, wantsExt, extTarget, Na]);
  const br = useMastersBranches(scanSans, scanFrom, user, bOpts, otherChapters, src);
  const opp = sideName(user === 'w' ? 'b' : 'w');
  const lines: PlayLine[] = useMemo(() => {
    const main: PlayLine = { id: 'main', label: 'Main line', steps: mainSteps, start: chapterSkip };
    return [
      main,
      ...br.branches.map((b) => ({
        id: `${b.ply}:${b.san}`,
        label: `If ${moveLabel(b.ply, b.san)}`,
        detail: `${pctText(b.share)} of games`,
        start: b.ply,
        steps: [
          ...mainSteps.slice(0, b.ply).map((s) => ({ san: s.san })),
          {
            san: b.san,
            alt: true,
            games: b.games,
            text: `Instead of ${moveLabel(b.ply, authoredSans[b.ply])}, ${opp} can play ${moveLabel(b.ply, b.san)} – chosen in ${pctText(b.share)} of ${gamesWord} here (${formatCount(b.games)} games). Learn how to answer it.`,
          },
          ...b.cont.map((m) => ({ san: m.san, games: m.games })),
        ],
      })),
    ];
  }, [mainSteps, br.branches, chapterSkip, authoredSans, opp, gamesWord]);
  const branchesLoading = br.status === 'loading';

  const [lineIdx, setLineIdx] = useState(0);
  const line = lines[lineIdx] ?? lines[0];
  const isMain = line.id === 'main';
  const steps = line.steps;
  const N = steps.length;
  const skip = line.start;
  const sans = useMemo(() => steps.map((s) => s.san), [steps]);
  const extLoading = isMain && wantsExt && ext.status === 'loading';
  const [learned, setLearned] = useState<string[]>([]);
  useEffect(() => {
    if (lineIdx >= lines.length) setLineIdx(0);
  }, [lineIdx, lines.length]);

  const [phase, setPhase] = useState<Phase>('learn');
  const [started, setStarted] = useState(false);
  useFocusMode(started);
  const [ply, setPly] = useState(0);
  const [reached, setReached] = useState(0);
  const [quiz, setQuiz] = useState(() => readLs(QUIZ_KEY, '0') === '1');
  // The first time through a chapter always shows the guiding arrows; "Quiz me" only applies once it's learned.
  const firstTime = !completed.includes(chapter.id) || (!isMain && !learned.includes(line.id));
  const quizOn = quiz && !firstTime;
  const [hint, setHint] = useState(0);
  const [feedback, setFeedback] = useState<{ tone: 'bad' | 'info'; text: string; wrong?: string } | null>(null);
  const [flash, setFlash] = useState<Record<string, string>>({});
  const [explore, setExplore] = useState<{ base: number; moves: string[] } | null>(null);
  const [orientation, setOrientation] = useState(user);
  const [adding, setAdding] = useState<null | { line: string[]; comments?: Record<number, string>; extra?: string[][]; openAt?: string[] }>(null);
  const reps = useStore((s) => s.repertoires);
  const [revealed, setRevealed] = useState(false);
  const [misses, setMisses] = useState<Record<string, number>>({});
  const [engineOn, setEngineOn] = useState(() => readLs(ENGINE_KEY, '0') === '1');
  // End-of-line "main ideas": whose plans are shown, and which one is picked (null = all of them).
  const [ideaSide, setIdeaSide] = useState<Side>(user);
  const [ideaSel, setIdeaSel] = useState<number | null>(null);
  useEffect(() => {
    setIdeaSel(null);
    setIdeaSide(user);
  }, [chapter.id, line.id, phase, user]);

  // Only count a chapter as "where you left off" once you actually start it – just looking at a
  // lesson page shouldn't put it in "Your lessons" or the home page's Continue card.
  useEffect(() => {
    if (started) visitChapter(opening.id, chapter.id);
  }, [started, opening.id, chapter.id]);

  // Keep your place: the line, phase and move are saved per chapter, so leaving (Back, another tab,
  // closing the app) and returning carries on from the same move. Restored once the lines have loaded.
  type Snap = { lineId: string; phase: Phase; ply: number; reached: number; learned: string[]; misses: Record<string, number> };
  const resumeKey = `lesson|${opening.id}|${chapter.id}`;
  const pendingResume = useRef<Snap | null>(readResume<Snap>(resumeKey, 14 * 86400000));
  useEffect(() => {
    const r = pendingResume.current;
    if (!r || branchesLoading || extLoading) return;
    pendingResume.current = null;
    const i = lines.findIndex((l) => l.id === r.lineId);
    if (i < 0 || r.reached === 0) return;
    const len = lines[i].steps.length;
    setLearned(r.learned);
    setMisses(r.misses);
    setPhase(r.phase);
    setLineIdx(i);
    setPly(Math.min(r.ply, len));
    setReached(Math.min(r.reached, len));
    setStarted(true);
  }, [branchesLoading, extLoading, lines]);
  useEffect(() => {
    if (pendingResume.current) return;
    if (!started) return clearResume(resumeKey);
    writeResume<Snap>(resumeKey, { lineId: line.id, phase, ply: reached, reached, learned, misses });
    noteActivity({
      kind: 'lesson',
      title: `Lesson: ${opening.name}`,
      detail: chapter.title,
      href: href(`/lesson/${opening.id}`, { chapter: chapter.id }),
    });
  }, [started, line.id, phase, reached, learned, misses, resumeKey, opening, chapter]);

  // If the line got shorter (depth change), pull the position back inside it.
  useEffect(() => {
    if (reached > N) {
      setReached(N);
      setPly((p) => Math.min(p, N));
    }
  }, [N, reached]);

  const practicing = phase === 'practice';
  const atFrontier = ply === reached;
  const finished = reached === N && N > 0 && !extLoading;
  const practiceDone = practicing && finished;
  useEffect(() => {
    if (practiceDone) playSound('solved');
  }, [practiceDone]);
  const learnDone = !practicing && finished;
  const inPre = ply < skip;
  const nextIsUser = ply < N && !inPre && sideAtPly(ply) === user;
  const justPlayed = ply > 0 ? steps[ply - 1] : null;
  // In guided mode your move's reason is shown before you play it, so there's no need to stop and read it again after.
  const previewsReason = !practicing && !quizOn;
  const upcoming = nextIsUser && atFrontier && previewsReason && !explore ? steps[ply] : null;
  const pauseAfterUserMove = !practicing && !previewsReason && ply > skip && !!justPlayed?.text && sideAtPly(ply - 1) === user;
  const waitingContinue = started && atFrontier && ply < N && !nextIsUser && !inPre && pauseAfterUserMove && !explore;

  const advance = useCallback(() => {
    setPly((p) => {
      const np = p + 1;
      setReached((r) => Math.max(r, np));
      return np;
    });
    setFeedback(null);
    setHint(0);
    setRevealed(false);
  }, []);

  // Auto-play: the moves before the chapter starts, and the opponent's replies.
  useEffect(() => {
    if (!started || explore || !atFrontier || ply >= N) return;
    if (!inPre && (nextIsUser || pauseAfterUserMove)) return;
    const t = setTimeout(advance, inPre ? 220 : (practicing ? 450 : 700) * replyFactor());
    return () => clearTimeout(t);
  }, [started, explore, atFrontier, ply, N, nextIsUser, pauseAfterUserMove, advance, inPre, practicing]);

  // Mark complete when the end of the line is reached while learning.
  useEffect(() => {
    if (!finished || phase !== 'learn') return;
    if (isMain && !completed.includes(chapter.id)) markChapter(opening.id, chapter.id, true);
    setLearned((l) => (l.includes(line.id) ? l : [...l, line.id]));
  }, [finished, phase, completed, chapter.id, opening.id, isMain, line.id]);
  useEffect(() => {
    if (finished && phase === 'learn' && !explore) playSound('complete');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, phase, line.id]);

  useEffect(() => {
    if (!Object.keys(flash).length) return;
    const t = setTimeout(() => setFlash({}), 700);
    return () => clearTimeout(t);
  }, [flash]);

  const boardSans = explore ? [...sans.slice(0, explore.base), ...explore.moves] : sans.slice(0, ply);
  const fen = fenAfter(boardSans);

  const onMove = (from: string, to: string) => {
    const res = tryMove(fen, from, to);
    if (!res) return false;
    if (explore) {
      setExplore({ ...explore, moves: [...explore.moves, res.san] });
      return true;
    }
    if (!started) setStarted(true);
    if (ply < N && res.san === sans[ply]) {
      if (atFrontier) {
        setFlash({ [to]: 'hl-good' });
        playSound('correct');
        advance();
      } else setPly(ply + 1);
      return true;
    }
    if (atFrontier && nextIsUser) {
      setFlash({ [to]: 'hl-bad' });
      playSound('wrong');
      if (practicing && !practiceDone) {
        setMisses((m) => ({ ...m, [`${line.id}:${ply}`]: (m[`${line.id}:${ply}`] ?? 0) + 1 }));
        setFeedback({ tone: 'bad', text: `${res.san} isn’t the move from this line. Try again.` });
        setHint((h) => Math.min(2, h + 1));
        return false;
      }
      setFeedback({ tone: 'bad', text: `${res.san} is not the move this lesson teaches here.`, wrong: res.san });
      if (quizOn) setHint((h) => Math.min(2, h + 1));
      return false;
    }
    if (practicing && !practiceDone) return false;
    setExplore({ base: ply, moves: [res.san] });
    return true;
  };

  const goto = (p: number) => {
    setExplore(null);
    setFeedback(null);
    setPly(Math.max(0, Math.min(reached, p)));
  };

  const next = () => {
    if (explore) return;
    if (!started) {
      setStarted(true);
      return;
    }
    if (ply < reached) setPly(ply + 1);
    else if (ply < N && !practicing) {
      if (nextIsUser) setRevealed(true);
      advance();
    }
  };
  const prev = () => {
    if (explore) {
      if (explore.moves.length > 1) setExplore({ ...explore, moves: explore.moves.slice(0, -1) });
      else setExplore(null);
      return;
    }
    goto(ply - 1);
  };

  /** Jump to this position in your repertoire – adding the lesson line first if it isn't there yet. */
  const editInRepertoire = () => {
    const at = explore ? [...sans.slice(0, explore.base), ...explore.moves] : sans.slice(0, ply);
    const mine = reps.filter((r) => r.side === user);
    const has = mine.find((r) => at.length > 0 && storedPrefix(r.root, at) === at.length);
    if (has) {
      navigate(`/repertoire/${has.id}?line=${movesParam(at)}`);
      return;
    }
    const line = explore ? at : sans;
    setAdding({ line, comments: commentsFor(line), openAt: at });
  };

  useArrowKeys({
    prev,
    next,
    first: () => goto(0),
    last: () => goto(reached),
    flip: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
  });

  const setDepth = (d: Depth) => {
    setDepthState(d);
    writeLs(DEPTH_KEY, d);
  };
  const toggleQuiz = () => {
    const q = !quiz;
    setQuiz(q);
    setHint(0);
    writeLs(QUIZ_KEY, q ? '1' : '0');
  };
  const toggleEngine = () => {
    setEngineOn((e) => {
      writeLs(ENGINE_KEY, e ? '0' : '1');
      return !e;
    });
  };

  /** Switch to another line of the chapter. Branches start at the point where the opponent deviates. */
  const goLine = (i: number, nextPhase: Phase = phase) => {
    const l = lines[i];
    if (!l) return;
    const st = l.id === 'main' ? 0 : l.start;
    setPhase(nextPhase);
    setLineIdx(i);
    setExplore(null);
    setFeedback(null);
    setHint(0);
    setRevealed(false);
    setPly(st);
    setReached(st);
    setStarted(true);
  };
  const restartLearn = () => {
    setPhase('learn');
    setLineIdx(0);
    setExplore(null);
    setPly(0);
    setReached(0);
    setStarted(false);
    setFeedback(null);
  };
  const practiceOrder = lines.map((l, i) => (learned.includes(l.id) || i === 0 ? i : -1)).filter((i) => i >= 0);
  const startPractice = () => {
    setMisses({});
    goLine(practiceOrder[0] ?? 0, 'practice');
  };
  const unlearned = (i: number) => i !== lineIdx && !learned.includes(lines[i].id);
  const nextLearnIdx = (() => {
    const after = lines.findIndex((_, i) => i > lineIdx && unlearned(i));
    return after >= 0 ? after : lines.findIndex((_, i) => unlearned(i));
  })();
  const nextLearn = nextLearnIdx >= 0 ? lines[nextLearnIdx] : null;
  const nextPracticeIdx = practiceOrder.find((i) => i > lineIdx);
  const keepPlaying = () => setExplore({ base: reached, moves: [] });

  const commentsFor = (l: string[]) =>
    Object.fromEntries(
      mainSteps
        .map((st, i) => [i, st.text ?? ''] as const)
        .filter(([i, t]) => t && i < l.length && l.slice(0, i + 1).join(' ') === mainSteps.slice(0, i + 1).map((x) => x.san).join(' ')),
    );

  // ----- main ideas (end of a line) -----
  const showIdeas = !explore && atFrontier && (learnDone || (practiceDone && nextPracticeIdx === undefined));
  const ideaPlans = chapter.plans[ideaSide === 'w' ? 'white' : 'black'];
  const ideaMarks = showIdeas ? ideaPlans.map((p) => planMarks(fen, ideaSide, p)) : [];

  // ----- shapes -----
  let shapes: DrawShape[] = [];
  if (showIdeas) {
    shapes = ideaMarks.flatMap((ms, i) =>
      ideaSel === null || ideaSel === i
        ? ms.map((m) => ({ orig: m.orig as Key, dest: m.dest as Key | undefined, brush: m.opp ? 'red' : IDEA_BRUSH[i % IDEA_BRUSH.length] }))
        : [],
    );
  } else if (!explore) {
    const showNotes = !practicing;
    if (!started && index === 0 && ply === 0) shapes = parseShapes(lesson.introShapes);
    else if (showNotes && justPlayed && started && !inPre) {
      // Arrows from the opponent's pieces show their idea (red); arrows from yours show your plan (green).
      const pos = new Chess(fen);
      shapes = parseShapes(justPlayed.shapes).map((x) => {
        if (!x.dest) return x;
        const pc = pos.get(x.orig as Square);
        if (!pc) return x;
        if (pc.color !== user && (x.brush === 'green' || x.brush === 'blue')) return { ...x, brush: 'red' };
        if (pc.color === user && x.brush === 'blue') return { ...x, brush: 'green' };
        return x;
      });
    }
    if (started && atFrontier && nextIsUser) {
      const sq = sanSquares(fen, sans[ply]);
      if (sq) {
        const hideArrow = practicing || quizOn;
        // Blue means "play this move": any other blue arrow on the board turns green so there's only one to follow.
        if (!hideArrow || hint >= 2)
          shapes = [...shapes.map((x) => (x.brush === 'blue' && x.dest ? { ...x, brush: 'green' } : x)), { orig: sq[0] as Key, dest: sq[1] as Key, brush: 'paleBlue' }];
        else if (hint === 1) shapes = [...shapes, { orig: sq[0] as Key, brush: 'paleBlue' }];
      }
    }
  }

  const engineAllowed = !!explore || learnDone || practiceDone;
  const movable = explore || (!atFrontier && !practicing) || learnDone || practiceDone ? 'both' : started && nextIsUser ? user : null;
  const lastMove = lastMoveSquares(boardSans);
  const nextChapter = lesson.chapters[index + 1];
  const ideasBlock = showIdeas && ideaPlans.length > 0 && (
    <div className="ideas">
      <div className="ideas-head">
        <strong>
          <Icon name="bulb" size={16} /> Main ideas
        </strong>
        <div className="seg seg-sm" role="radiogroup" aria-label="Whose plans">
          {(['w', 'b'] as Side[]).map((s) => (
            <button
              key={s}
              role="radio"
              aria-checked={ideaSide === s}
              className={ideaSide === s ? 'active' : ''}
              onClick={() => {
                setIdeaSide(s);
                setIdeaSel(null);
              }}
            >
              {sideName(s)}
              {s === user ? ' (you)' : ''}
            </button>
          ))}
        </div>
      </div>
      <ul className="ideas-list">
        {ideaPlans.map((p, i) => (
          <li key={p}>
            <button
              className={`idea ${ideaSel === i ? 'active' : ''} ${ideaSel !== null && ideaSel !== i ? 'dim' : ''}`}
              aria-pressed={ideaSel === i}
              onClick={() => setIdeaSel(ideaSel === i ? null : i)}
            >
              <span className={`idea-dot ${ideaMarks[i]?.length ? `c${i % IDEA_BRUSH.length}` : 'none'}`} />
              <span>{p}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small ideas-foot">
        Arrows show where the pieces and pawns are heading{ideaMarks.some((ms) => ms.some((m) => m.opp)) ? '; red marks targets and the other side’s moves' : ''}. Tap an idea to see it on
        its own.
      </p>
    </div>
  );
  const pieceName = (san: string) => ({ N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' })[san[0]] ?? (san.startsWith('O-O') ? 'king' : 'pawn');
  const practicedLines = practiceOrder.map((i) => lines[i]);
  const userPlies = practicedLines.flatMap((l) =>
    l.steps.map((_, i) => i).filter((i) => i >= (l.id === 'main' ? l.start : l.start + 1) && sideAtPly(i) === user).map((i) => ({ l, i })),
  );
  const missKey = (x: { l: PlayLine; i: number }) => `${x.l.id}:${x.i}`;
  const firstTry = userPlies.filter((x) => !misses[missKey(x)]).length;
  const allLines = lines.map((l) => l.steps.map((s) => s.san));
  const allLearned = lines.every((l) => learned.includes(l.id) || l.id === line.id);

  const nextChapterButton = (primary: boolean, label?: string) =>
    nextChapter ? (
      <LinkButton variant={primary ? 'primary' : 'secondary'} iconRight="right" href={href(`/lesson/${opening.id}`, { chapter: nextChapter.id })}>
        {label ?? `Next: ${nextChapter.title}`}
      </LinkButton>
    ) : (
      <LinkButton variant={primary ? 'primary' : 'secondary'} href={`#/opening/${opening.id}`}>
        Finish lesson
      </LinkButton>
    );

  // ----- panel content -----
  let body;
  if (!started) {
    body = (
      <div className="lesson-card intro">
        {index === 0 && <p>{lesson.intro}</p>}
        <p>
          <strong>This chapter:</strong> {chapter.intro}
        </p>
        {skip > 0 && (
          <p className="muted small">
            Starts after <span className="mono">{formatLine(authoredSans.slice(0, skip))}</span> – these moves are played for you.
          </p>
        )}
        <ul className="howto small muted">
          <li>
            You play <strong>{sideName(user)}</strong>. Make your moves on the board; the other side replies automatically.
          </li>
          <li>Arrows show plans and targets. Press → to step forward, ← to go back.</li>
          <li>Medium, Long and Deep also teach {opp}’s most common other replies ({gamesWord}). Afterwards you replay everything from memory.</li>
        </ul>
        <Button variant="primary" size="lg" icon="play" onClick={() => setStarted(true)}>
          Start chapter
        </Button>
      </div>
    );
  } else if (explore) {
    const line = [...sans.slice(0, explore.base), ...explore.moves];
    const extending = explore.base === N;
    body = (
      <div className="lesson-card explore">
        <div className="explore-head">
          <div>
            <div className="kicker">
              <Icon name="compass" size={15} /> {extending ? 'Playing on from the end of the line' : 'Exploring on your own'}
            </div>
            <div className="mono small">{explore.moves.length ? formatLine(explore.moves, explore.base) : 'Make a move for either side.'}</div>
          </div>
          <Button variant="ghost" size="sm" icon="left" onClick={() => setExplore(null)}>
            Back to lesson
          </Button>
        </div>
        {explore.moves.length > 0 && (
          <div className="save-extra">
            <span className="small">
              {extending
                ? `Keep these ${explore.moves.length} extra move${explore.moves.length > 1 ? 's' : ''} as part of your line?`
                : 'Like this alternative? Save it as a branch.'}
            </span>
            <Button size="sm" variant="primary" icon="plus" onClick={() => setAdding({ line, comments: commentsFor(line) })}>
              Add to repertoire
            </Button>
          </div>
        )}
        <div className="hide-phone">
          <EnginePanel fen={fen} enabled={engineOn} plyOffset={line.length} onPlay={(san) => setExplore({ ...explore, moves: [...explore.moves, san] })} />
        </div>
        <ExplorerPanel fen={fen} onPlay={(san) => setExplore({ ...explore, moves: [...explore.moves, san] })} maxRows={6} />
      </div>
    );
  } else {
    body = (
      <div className={`lesson-card ${practicing ? 'practice' : ''}`}>
        {practicing && !practiceDone && (
          <div className="kicker practice-kicker">
            <Icon name="target" size={15} /> Practice from memory · no arrows
            {lines.length > 1 && ` · line ${practiceOrder.indexOf(lineIdx) + 1} of ${practiceOrder.length}`}
          </div>
        )}
        {!isMain && (
          <div className="kicker branch-kicker">
            <Icon name="tree" size={15} /> {line.label} <span className="muted">· {line.detail}</span>
          </div>
        )}
        {ply > 0 && justPlayed && !inPre ? (
          <div className="explain">
            <div className="explain-move">
              <span className={`dot side-${sideAtPly(ply - 1)}`} />
              {moveLabel(ply - 1, justPlayed.san)}
              {sideAtPly(ply - 1) !== user && justPlayed.text && !practicing && <span className="explain-who">{sideName(sideAtPly(ply - 1))}’s idea</span>}
              {justPlayed.alt ? <span className="tag tag-warn">other reply</span> : justPlayed.games !== undefined && <span className="tag tag-muted">{src.db === 'masters' ? 'master games' : 'Lichess games'}</span>}
            </div>
            {justPlayed.text && (!practicing || justPlayed.alt) && <p>{justPlayed.text}</p>}
            {justPlayed.games !== undefined && !justPlayed.alt && !practicing && (
              <p className="muted small">
                The most-played move here in {formatCount(justPlayed.games)} {gamesWord}. This part of the line has no notes – check the plans
                below and the explorer if you want to know more.
              </p>
            )}
          </div>
        ) : (
          <div className="explain">
            <p>{inPre ? 'Setting up the starting position…' : lesson.intro}</p>
          </div>
        )}
        {upcoming?.text && (
          <div className="explain explain-yours">
            <div className="explain-move">
              <span className={`dot side-${user}`} />
              {moveLabel(ply, upcoming.san)}
              <span className="explain-who yours">Your move</span>
            </div>
            <p>{upcoming.text}</p>
          </div>
        )}

        {feedback && (
          <div className={`feedback ${feedback.tone}`}>
            <Icon name={feedback.tone === 'bad' ? 'alert' : 'info'} size={16} />
            <div className="grow">
              {feedback.text}{' '}
              {feedback.wrong && <span className="muted">Try again, or explore what happens after {feedback.wrong}.</span>}
            </div>
            {feedback.wrong && (
              <Button size="sm" variant="ghost" onClick={() => setExplore({ base: ply, moves: [feedback.wrong!] })}>
                Explore {feedback.wrong}
              </Button>
            )}
          </div>
        )}

        <div className="prompt">
          {!atFrontier ? (
            <>
              <span className="muted">Reviewing an earlier move.</span>
              <Button size="sm" variant="primary" iconRight="right" onClick={() => setPly(reached)}>
                Back to the latest move
              </Button>
            </>
          ) : extLoading && ply >= N ? (
            <span className="muted">
              <span className="typing" /> Loading the rest of the line from {gamesWord}…
            </span>
          ) : learnDone || practiceDone ? null : inPre ? (
            <span className="muted">
              <span className="typing" /> Playing the opening moves…
            </span>
          ) : nextIsUser ? (
            practicing || (quizOn && hint < 2 && !revealed) ? (
              <>
                <span>
                  <strong>What do you play here?</strong>
                </span>
                <span className="btn-row">
                  <Button size="sm" icon="bulb" onClick={() => setHint((h) => Math.min(2, h + 1))} disabled={hint >= 2}>
                    {hint === 0 ? 'Hint' : 'Show move'}
                  </Button>
                </span>
              </>
            ) : (
              <span>
                <strong>Your move:</strong> play <span className="mono strong">{sans[ply]}</span>{' '}
                <span className="muted">– move the {pieceName(sans[ply])} along the blue arrow.</span>
              </span>
            )
          ) : waitingContinue ? (
            <>
              <span className="muted">Read the note, then continue.</span>
              <Button size="sm" variant="primary" iconRight="right" onClick={advance}>
                Continue
              </Button>
            </>
          ) : (
            <span className="muted">
              <span className="typing" /> {sideName(sideAtPly(ply))} is replying…
            </span>
          )}
        </div>

        {learnDone && atFrontier && (
          <div className="complete">
            <div className="complete-head">
              <span className="complete-icon">
                <Icon name="check" size={18} />
              </span>
              <div>
                <strong>{lines.length > 1 ? `${line.label} – learned` : 'Line complete'}</strong>
                <div className="muted small">
                  {nextLearn
                    ? nextLearn.id === 'main'
                      ? 'Next: the main line of this chapter.'
                      : `${isMain ? 'Your opponent won’t always play this. ' : ''}Next: what to do ${nextLearn.label.replace(/^If/, 'if')} (${nextLearn.detail}).`
                    : branchesLoading
                      ? 'Looking up the other replies your opponent might play…'
                      : lines.length > 1
                        ? `All ${lines.length} lines learned. Now play them again from memory – no arrows, no notes.`
                        : 'Now play it again from memory – no arrows, no notes. That’s what makes it stick.'}
                </div>
              </div>
            </div>
            {ideasBlock}
            {showIdeas && <ModelGameCard line={sans} side={user} openingId={opening.id} />}
            <div className="btn-row">
              {nextLearn ? (
                <>
                  <Button variant="primary" iconRight="right" onClick={() => goLine(nextLearnIdx, 'learn')}>
                    {nextLearn.id === 'main' ? 'Learn the main line' : 'Learn the next reply'}
                  </Button>
                  <Button icon="target" onClick={startPractice}>
                    Practise what I’ve learned
                  </Button>
                </>
              ) : (
                <Button variant="primary" icon="target" onClick={startPractice}>
                  Practise {lines.length > 1 ? `all ${practiceOrder.length} lines` : 'from memory'}
                </Button>
              )}
              <Button icon="compass" onClick={keepPlaying}>
                Keep playing from here
              </Button>
              <Button icon="plus" onClick={() => setAdding({ line: sans, comments: commentsFor(sans), extra: allLearned ? allLines.filter((l) => l.join(' ') !== sans.join(' ')) : undefined })}>
                {allLearned && lines.length > 1 ? `Add all ${lines.length} lines` : 'Add to repertoire'}
              </Button>
              <Button variant="ghost" icon="edit" onClick={editInRepertoire}>
                Edit in repertoire
              </Button>
              <LinkButton variant="ghost" icon="play" href={href('/play', { o: opening.id })}>
                Play it against a bot
              </LinkButton>
            </div>
            <div className="complete-foot small">
              <button className="linkish" onClick={restartLearn}>
                Restart the lesson
              </button>
              {nextChapter && (
                <>
                  <span className="muted">·</span>
                  <a href={href(`/lesson/${opening.id}`, { chapter: nextChapter.id })}>Skip practice and go to the next chapter</a>
                </>
              )}
            </div>
          </div>
        )}

        {practiceDone && atFrontier && nextPracticeIdx !== undefined && (
          <div className="complete">
            <div className="complete-head">
              <span className="complete-icon">
                <Icon name="check" size={18} />
              </span>
              <div>
                <strong>{line.label} done</strong>
                <div className="muted small">Next: {lines[nextPracticeIdx].label} – what do you play?</div>
              </div>
            </div>
            <div className="btn-row">
              <Button variant="primary" iconRight="right" onClick={() => goLine(nextPracticeIdx, 'practice')}>
                Next line
              </Button>
            </div>
          </div>
        )}

        {practiceDone && atFrontier && nextPracticeIdx === undefined && (
          <div className="complete">
            <div className="complete-head">
              <span className={`complete-icon ${firstTry === userPlies.length ? '' : 'warn'}`}>
                <Icon name={firstTry === userPlies.length ? 'check' : 'retry'} size={18} />
              </span>
              <div>
                <strong>
                  {firstTry === userPlies.length
                    ? `Perfect – every move from memory${practicedLines.length > 1 ? `, across ${practicedLines.length} lines` : ''}!`
                    : `You found ${firstTry} of ${userPlies.length} moves first time.`}
                </strong>
                <div className="muted small">
                  {nextChapter ? (
                    <>
                      Ready for chapter {index + 2}, <em>{nextChapter.title}</em>?
                    </>
                  ) : (
                    'That was the last chapter of this lesson.'
                  )}
                </div>
              </div>
            </div>
            {ideasBlock}
            {showIdeas && <ModelGameCard line={sans} side={user} openingId={opening.id} />}
            <div className="btn-row">
              {firstTry === userPlies.length ? (
                <>
                  {nextChapterButton(true, nextChapter ? 'Yes, next chapter' : undefined)}
                  <Button icon="retry" onClick={startPractice}>
                    Practise again
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="primary" icon="retry" onClick={startPractice}>
                    Practise again
                  </Button>
                  {nextChapterButton(false, nextChapter ? 'Move on anyway' : undefined)}
                </>
              )}
            </div>
            <div className="btn-row">
              <Button size="sm" variant="ghost" icon="compass" onClick={keepPlaying}>
                Keep playing from here
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon="plus"
                onClick={() => setAdding({ line: allLines[0], comments: commentsFor(allLines[0]), extra: practicedLines.slice(1).map((l) => l.steps.map((x) => x.san)) })}
              >
                {practicedLines.length > 1 ? `Add all ${practicedLines.length} lines` : 'Add to repertoire'}
              </Button>
              <Button variant="ghost" icon="edit" onClick={editInRepertoire}>
                Edit in repertoire
              </Button>
            </div>
            {userPlies.some((x) => misses[missKey(x)]) && (
              <p className="muted small">
                Missed:{' '}
                {userPlies
                  .filter((x) => misses[missKey(x)])
                  .map((x) => moveLabel(x.i, x.l.steps[x.i].san))
                  .join(', ')}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page lesson-page">
      {started ? (
        <SessionBar
          title={opening.name}
          detail={`${chapter.title}${practicing ? ' · practice' : ''}`}
          progress={N ? reached / N : 0}
          endHref={`#/opening/${opening.id}`}
          endLabel="End lesson"
        />
      ) : (
        <nav className="crumbs" aria-label="Breadcrumb">
          <a href="#/library">Library</a>
          <Icon name="right" size={14} />
          <a href={`#/opening/${opening.id}`}>{opening.name}</a>
          <Icon name="right" size={14} />
          <span>Lesson</span>
        </nav>
      )}

      <div className="board-layout">
        <div className="board-col">
          {!started && (
            <BoardTop>
              <ChapterStrip
                items={lesson.chapters.map((c) => ({ id: c.id, label: c.title, done: completed.includes(c.id) }))}
                current={chapter.id}
                onPick={(id) => navigate(href(`/lesson/${opening.id}`, { chapter: id }).slice(1))}
              />
            </BoardTop>
          )}
          {started && (
            <BoardTop>
              {explore ? (
                <MoveStrip sans={boardSans} ply={boardSans.length} classFor={(i) => (i >= explore.base ? 'xp' : undefined)} />
              ) : (
                <MoveStrip sans={sans.slice(0, reached)} ply={ply} onSelect={goto} classFor={(i) => (i < skip ? 'pre' : undefined)} label="Your first move is next" />
              )}
              <EngineStrip
                fen={fen}
                enabled={engineOn && (!!explore || engineAllowed)}
                plyOffset={boardSans.length}
                onPlay={(san) => setExplore(explore ? { ...explore, moves: [...explore.moves, san] } : { base: reached, moves: [san] })}
              />
            </BoardTop>
          )}
          <Board fen={fen} orientation={orientation} movable={movable} onMove={onMove} lastMove={lastMove} shapes={shapes} highlights={flash} />
          <div className="board-controls">
            <button className="icon-btn step-btn" onClick={prev} aria-label="Previous move" disabled={!explore && ply === 0}>
              <Icon name="left" />
            </button>
            <button className="icon-btn step-btn" onClick={next} aria-label="Next move" disabled={!!explore || (atFrontier && (finished || practicing))}>
              <Icon name="right" />
            </button>
            <span className="grow" />
            <button className="icon-btn jump-btn jump-first" onClick={() => goto(0)} aria-label="Go to start" disabled={!!explore || ply === 0}>
              <Icon name="first" />
            </button>
            <button className="icon-btn jump-btn jump-last" onClick={() => goto(reached)} aria-label="Go to latest move" disabled={!!explore}>
              <Icon name="last" />
            </button>
            <button className="icon-btn" onClick={editInRepertoire} aria-label="Edit in my repertoire" title="Edit this line in my repertoire">
              <Icon name="edit" />
            </button>
            <label className={`toggle ${engineAllowed ? '' : 'disabled'}`} title={engineAllowed ? 'Show Stockfish’s best lines' : 'Engine lines unlock once you finish the line or start exploring'}>
              <input type="checkbox" checked={engineOn && engineAllowed} onChange={toggleEngine} disabled={!engineAllowed} />
              <span>Engine<span className="hide-narrow"> lines</span></span>
            </label>
            <button className="icon-btn" onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))} aria-label="Flip board" title="Flip board (F)">
              <Icon name="flip" />
            </button>
          </div>
        </div>

        <div className="side-col">
          <div className="lesson-head">
            <div className="row-gap wrap">
              <SideBadge side={user} />
              <span className="muted small chapter-count">
                Chapter {index + 1} of {lesson.chapters.length}
              </span>
              <span className="grow" />
              <div className="seg seg-sm" role="radiogroup" aria-label="Line length">
                {DEPTHS.map((d) => (
                  <button
                    key={d.id}
                    role="radio"
                    aria-checked={depth === d.id}
                    className={depth === d.id ? 'active' : ''}
                    title={d.hint}
                    disabled={practicing && !practiceDone}
                    onClick={() => setDepth(d.id)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="chapter-select">
              <select
                className="select"
                value={chapter.id}
                onChange={(e) => navigate(href(`/lesson/${opening.id}`, { chapter: e.target.value }).slice(1))}
                aria-label="Choose chapter"
              >
                {lesson.chapters.map((c, i) => (
                  <option key={c.id} value={c.id}>
                    {completed.includes(c.id) ? '✓ ' : ''}
                    {i + 1}. {c.title}
                  </option>
                ))}
              </select>
            </div>
            <h1 className="h2 lesson-title">{chapter.title}</h1>
            <div className="muted xsmall depth-note">
              {Math.ceil(N / 2)} moves ·{' '}
              {DEPTHS.find((d) => d.id === depth)!.hint}
              {wantsExt && ext.status === 'error' && ` – ${gamesWord} could not be loaded, showing the lesson line only.`}
              {wantsExt && ext.status === 'ok' && allSteps.length <= Na && ' – no further master moves with enough games.'}
            </div>
          </div>

          {body}
          {engineAllowed && !explore && engineOn && (
            <div className="card tight hide-phone">
              <EnginePanel fen={fen} enabled plyOffset={boardSans.length} onPlay={(san) => setExplore({ base: reached, moves: [san] })} />
            </div>
          )}

          {(lines.length > 1 || branchesLoading) && (
            <div className="card tight lines-card">
              <div className="panel-head">
                <h3>
                  {opp}’s replies <span className="muted small">· {lines.length} line{lines.length > 1 ? 's' : ''}</span>
                </h3>
                {branchesLoading && (
                  <span className="muted xsmall">
                    <span className="typing" /> checking {gamesWord}…
                  </span>
                )}
              </div>
              <div className="line-picks">
                {lines.map((l, i) => {
                  const done = learned.includes(l.id);
                  const inPractice = practicing && !practiceOrder.includes(i);
                  return (
                    <button
                      key={l.id}
                      className={`line-pick ${i === lineIdx ? 'active' : ''} ${done ? 'done' : ''}`}
                      onClick={() => goLine(i)}
                      disabled={(practicing && !practiceDone) || inPractice}
                      data-plies={l.steps.length}
                      title={`${i === 0 ? 'The lesson’s main line' : `${l.label}: ${l.detail}`} · ${Math.ceil(l.steps.length / 2)} moves`}
                    >
                      <span className="lp-mark">{done ? <Icon name="check" size={13} /> : i + 1}</span>
                      <span className="lp-label">{l.label}</span>
                      {l.detail && <span className="lp-detail">{l.detail}</span>}
                    </button>
                  );
                })}
              </div>
              {br.status === 'error' && <p className="muted xsmall">Some replies couldn’t be loaded from the Lichess explorer ({br.error}).</p>}
              <details className="lines-source-fold">
                <summary className="muted xsmall">Where do these replies come from?</summary>
                <p className="muted xsmall">The replies are the moves most often played in real games at this point.</p>
                <div className="lines-source">
                  <span className="muted xsmall">Use games from:</span>
                  <DbPicker compact />
                </div>
              </details>
            </div>
          )}

          <div className={`card tight ${practicing ? 'hide-phone' : ''}`}>
            <div className="panel-head">
              <h3>
                <span className="hide-phone">Moves</span>
                <span className="phone-only">This line</span>
              </h3>
              <div className="row-gap">
                {!practicing && (
                  <label
                    className={`toggle ${firstTime ? 'disabled' : ''}`}
                    title={firstTime ? 'Available once you’ve learned this line with the arrows' : 'Hide your moves so you have to find them yourself'}
                  >
                    <input type="checkbox" checked={quizOn} onChange={toggleQuiz} disabled={firstTime} />
                    <span>Quiz me</span>
                  </label>
                )}
                {!explore && started && !practicing && (
                  <Button size="sm" variant="ghost" icon="compass" onClick={() => setExplore({ base: ply, moves: [] })}>
                    Explore
                  </Button>
                )}
              </div>
            </div>
            <MoveList
              className="hide-phone"
              sans={sans}
              ply={explore ? -1 : ply}
              onSelect={goto}
              maxSelectable={reached}
              classFor={(i) => (i >= reached ? 'locked' : i < skip ? 'pre' : steps[i]?.alt ? 'alt' : steps[i]?.games !== undefined ? 'master' : undefined)}
            />
          </div>

          <Section id="lesson-plans" title="Typical plans" icon="bulb" summary="What each side aims for">
            <div className="plans">
              {chapter.watchOut && (
                <div className="notice notice-warn small">
                  <Icon name="alert" size={16} />
                  <div>{chapter.watchOut}</div>
                </div>
              )}
              <div className="plan-cols">
                {([user, user === 'w' ? 'b' : 'w'] as Side[]).map((sd) => (
                  <div key={sd}>
                    <h4>
                      <span className={`dot side-${sd}`} /> {sd === user ? `Your plans (${sideName(sd)})` : `What ${sideName(sd)} aims for`}
                    </h4>
                    <ul>
                      {chapter.plans[sd === 'w' ? 'white' : 'black'].map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <p className="muted small">Plans describe common, well-documented approaches – not the only good moves.</p>
            </div>
          </Section>
          {trapsFor(opening.id).length > 0 && (
            <Section id="lesson-traps" title="If they go wrong" icon="target" summary="Traps and mistakes in this opening">
              <IfTheyGoWrong openingId={opening.id} side={opening.side} compact />
            </Section>
          )}
          <Section id="lesson-sources" title="Sources" icon="book" summary={`${chapter.sources.length} references`}>
            <p className="muted small">
              Notes in this chapter are written for this site and checked against these references. Moves marked “master games” in
              Long and Deep lines come from the Lichess Masters database (most-played move at each step).
            </p>
            <SourceList ids={chapter.sources} />
          </Section>
        </div>
      </div>

      {adding && (
        <AddToRepertoireDialog line={adding.line} side={user} suggestedName={opening.name} comments={adding.comments} extraLines={adding.extra} openAt={adding.openAt} onClose={() => setAdding(null)} />
      )}
    </div>
  );
}
