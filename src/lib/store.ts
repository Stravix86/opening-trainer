import { useSyncExternalStore } from 'react';
import type { Side } from './chess';
import type { PgnNode } from './pgn';

export interface RepNode {
  san: string;
  comment?: string;
  shapes?: string; // arrows/circles from an imported PGN, e.g. "Gd2d4 Rd5"
  children: RepNode[];
}

export interface Repertoire {
  id: string;
  name: string;
  side: Side;
  root: RepNode;
  example?: boolean;
  /** Optional sub-folder inside the White/Black folder, e.g. "Blitz" or "vs 1.d4". */
  folder?: string;
  createdAt: number;
  updatedAt: number;
}

export interface LineProgress {
  box: number; // 0..5 spaced-repetition box
  due: number; // timestamp
  attempts: number;
  passes: number;
  streak: number;
  lastResult: 'pass' | 'fail';
  lastAt: number;
  /** New moves were added to this line, so show it guided once more. */
  guide?: boolean;
}

export interface LessonProgress {
  completed: string[];
  lastChapter?: string;
  updatedAt: number;
}

export interface StudyChapter {
  id: string;
  name: string;
  fen: string;
  orientation: Side;
  root: PgnNode;
  headers?: Record<string, string>;
}

export interface Study {
  id: string;
  name: string;
  chapters: StudyChapter[];
  createdAt: number;
}

export interface DrillProgress {
  solved: boolean;
  clean: boolean; // solved at least once with no mistakes and no hints
  attempts: number;
  lastAt: number;
}
export interface EndgameProgress {
  sections: string[]; // guided sections completed
  drills: Record<string, DrillProgress>;
  updatedAt: number;
}

/* ---------- puzzles ---------- */
export interface PuzzleAttempt {
  /** Result of the latest try: true = solved with no mistakes, hints or solution shown. */
  ok: boolean;
  n: number; // tries
  at: number;
  ms: number; // time of the latest try
}
export interface WoodpeckerCycle {
  startedAt: number;
  finishedAt?: number;
  pos: number; // puzzles done in this cycle
  solved: number;
  failed: number;
  ms: number; // solving time (excludes time away)
}
export interface WoodpeckerSet {
  id: string;
  name: string;
  ids: string[];
  createdAt: number;
  cycles: WoodpeckerCycle[];
}
export interface PuzzleState {
  rating: number;
  games: number; // rated puzzles played
  ratingLog: number[]; // recent ratings, newest last
  history: Record<string, PuzzleAttempt>;
  /** Missed puzzles, brought back with spaced repetition. */
  review: Record<string, { box: number; due: number }>;
  sets: WoodpeckerSet[];
  day: { key: string; solved: number; tried: number };
  streak: number; // clean solves in a row
  best: number; // best streak
}
export const emptyPuzzles = (): PuzzleState => ({
  rating: 1500,
  games: 0,
  ratingLog: [],
  history: {},
  review: {},
  sets: [],
  day: { key: '', solved: 0, tried: 0 },
  streak: 0,
  best: 0,
});

/* ---------- mistakes from your own games ---------- */
export interface MistakeCard {
  /** Position key (board + side to move). */
  id: string;
  fen: string;
  /** The game's moves up to this position. */
  line: string[];
  color: Side;
  played: string;
  /** Good answers (SAN), best first. */
  best: string[];
  /** Engine's line after the best move (SAN), for the solution. */
  pv: string[];
  /** Win chance lost by the move played, 0..1. */
  loss: number;
  gameUrl: string;
  opponent: string;
  at: number;
  /** How many of your games reached this position and went wrong. */
  times: number;
  box: number;
  due: number;
  tries: number;
  fixed: number;
}

export interface AppState {
  version: 1;
  repertoires: Repertoire[];
  studies: Study[];
  training: Record<string, LineProgress>; // key: `${repId}|${line}`
  lessons: Record<string, LessonProgress>;
  endgames: Record<string, EndgameProgress>;
  puzzles: PuzzleState;
  mistakes: MistakeCard[];
  seeded: boolean;
}

const KEY = 'ot.state.v1';

const empty = (): AppState => ({ version: 1, repertoires: [], studies: [], training: {}, lessons: {}, endgames: {}, puzzles: emptyPuzzles(), mistakes: [], seeded: false });

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const s = JSON.parse(raw);
    if (s?.version !== 1) return empty();
    return { ...empty(), ...s, puzzles: { ...emptyPuzzles(), ...(s.puzzles ?? {}) } };
  } catch {
    return empty();
  }
}

let state: AppState = load();
const listeners = new Set<() => void>();
export let storageOk = true;

function commit(next: AppState) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageOk = true;
  } catch {
    storageOk = false;
  }
  listeners.forEach((l) => l());
}

export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => sel(state),
  );
}
export const getState = () => state;

export const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------- tree helpers ---------- */

export function findNode(root: RepNode, path: string[]): RepNode | null {
  let n: RepNode | undefined = root;
  for (const s of path) {
    n = n.children.find((c) => c.san === s);
    if (!n) return null;
  }
  return n;
}

/** All root→leaf lines. */
export function allLines(root: RepNode): string[][] {
  const out: string[][] = [];
  const walk = (n: RepNode, path: string[]) => {
    if (!n.children.length) {
      if (path.length) out.push(path);
      return;
    }
    for (const c of n.children) walk(c, [...path, c.san]);
  };
  walk(root, []);
  return out;
}

export function countMoves(root: RepNode): number {
  let n = 0;
  const walk = (x: RepNode) => x.children.forEach((c) => (n++, walk(c)));
  walk(root);
  return n;
}

/** How many plies of `line` are already stored. */
export function storedPrefix(root: RepNode, line: string[]): number {
  let n = root;
  let i = 0;
  for (const s of line) {
    const c = n.children.find((x) => x.san === s);
    if (!c) break;
    n = c;
    i++;
  }
  return i;
}

function clone(n: RepNode): RepNode {
  return { san: n.san, comment: n.comment, children: n.children.map(clone) };
}

function updateRep(id: string, fn: (r: Repertoire) => Repertoire) {
  commit({
    ...state,
    repertoires: state.repertoires.map((r) => (r.id === id ? { ...fn(r), updatedAt: Date.now() } : r)),
  });
}

/* ---------- actions ---------- */

export function createRepertoire(name: string, side: Side, opts: { example?: boolean } = {}): Repertoire {
  const r: Repertoire = {
    id: uid(),
    name: name.trim() || (side === 'w' ? 'White repertoire' : 'Black repertoire'),
    side,
    root: { san: '', children: [] },
    example: opts.example,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  commit({ ...state, repertoires: [...state.repertoires, r] });
  return r;
}

export function renameRepertoire(id: string, name: string) {
  updateRep(id, (r) => ({ ...r, name: name.trim() || r.name }));
}

export function setRepFolder(id: string, folder: string) {
  updateRep(id, (r) => ({ ...r, folder: folder.trim() || undefined }));
}

export function deleteRepertoire(id: string) {
  const training = Object.fromEntries(Object.entries(state.training).filter(([k]) => !k.startsWith(id + '|')));
  commit({ ...state, repertoires: state.repertoires.filter((r) => r.id !== id), training });
}

/** Merge a line into a repertoire. Returns the number of new moves added. */
export function addLine(id: string, line: string[], comments?: Record<number, string>): number {
  const rep = state.repertoires.find((r) => r.id === id);
  if (!rep) return 0;
  const root = clone(rep.root);
  let n = root;
  let added = 0;
  const oldLeafKey = (() => {
    // if we're extending an existing leaf, carry its training progress over
    const pre = storedPrefix(rep.root, line);
    const node = findNode(rep.root, line.slice(0, pre));
    return node && pre > 0 && !node.children.length && pre < line.length ? line.slice(0, pre).join(' ') : null;
  })();
  line.forEach((s, i) => {
    let c = n.children.find((x) => x.san === s);
    if (!c) {
      c = { san: s, children: [] };
      n.children.push(c);
      added++;
    }
    if (comments?.[i] && !c.comment) c.comment = comments[i];
    n = c;
  });
  let training = state.training;
  if (oldLeafKey && added) {
    const oldK = `${id}|${oldLeafKey}`;
    if (training[oldK]) {
      training = { ...training, [`${id}|${line.join(' ')}`]: { ...training[oldK], box: 0, due: 0, guide: true } };
      delete training[oldK];
    }
  }
  state = { ...state, training };
  updateRep(id, (r) => ({ ...r, root }));
  return added;
}

/** Delete the node at `path` and everything after it. */
export function deleteBranch(id: string, path: string[]) {
  if (!path.length) return;
  updateRep(id, (r) => {
    const root = clone(r.root);
    const parent = findNode(root, path.slice(0, -1));
    if (parent) parent.children = parent.children.filter((c) => c.san !== path[path.length - 1]);
    return { ...r, root };
  });
  const prefix = `${id}|${path.join(' ')}`;
  const training = Object.fromEntries(
    Object.entries(state.training).filter(([k]) => !(k === prefix || k.startsWith(prefix + ' '))),
  );
  commit({ ...state, training });
}

export function setComment(id: string, path: string[], comment: string) {
  updateRep(id, (r) => {
    const root = clone(r.root);
    const n = findNode(root, path);
    if (n) n.comment = comment.trim() || undefined;
    return { ...r, root };
  });
}

/** Move a child to the front of its siblings (main line). */
export function promoteBranch(id: string, path: string[]) {
  updateRep(id, (r) => {
    const root = clone(r.root);
    const parent = findNode(root, path.slice(0, -1));
    if (parent) {
      const i = parent.children.findIndex((c) => c.san === path[path.length - 1]);
      if (i > 0) parent.children.unshift(...parent.children.splice(i, 1));
    }
    return { ...r, root };
  });
}

/* ---------- training ---------- */

const DAY = 24 * 3600 * 1000;
/** Spaced-repetition intervals per stage (days). */
export const INTERVAL_DAYS = [0, 1, 3, 7, 16, 35];
const INTERVALS = INTERVAL_DAYS.map((d) => d * DAY);

export const trainKey = (repId: string, line: string[]) => `${repId}|${line.join(' ')}`;

export function recordResult(repId: string, line: string[], pass: boolean) {
  const k = trainKey(repId, line);
  const p = state.training[k];
  const now = Date.now();
  // Extra practice before a line is due shouldn't skip it ahead: playing it three times in an
  // afternoon is not the same as remembering it after a week. Early passes keep the schedule.
  const early = pass && !!p && p.due > now;
  const box = early ? p!.box : pass ? Math.min(5, (p?.box ?? 0) + 1) : 0;
  const next: LineProgress = {
    box,
    due: early ? p!.due : pass ? now + INTERVALS[box] : now,
    attempts: (p?.attempts ?? 0) + 1,
    passes: (p?.passes ?? 0) + (pass ? 1 : 0),
    streak: pass ? (p?.streak ?? 0) + 1 : 0,
    lastResult: pass ? 'pass' : 'fail',
    lastAt: now,
  };
  commit({ ...state, training: { ...state.training, [k]: next } });
}

export type Mastery = 'new' | 'struggling' | 'learning' | 'known';

export function mastery(p?: LineProgress): Mastery {
  if (!p) return 'new';
  if (p.lastResult === 'fail') return 'struggling';
  if (p.box >= 3) return 'known';
  return 'learning';
}

export const MASTERY_LABEL: Record<Mastery, string> = {
  new: 'Not trained',
  struggling: 'Needs practice',
  learning: 'Learning',
  known: 'Known well',
};

export function isDue(p?: LineProgress): boolean {
  return !p || p.due <= Date.now();
}

/** Started lines whose review is due (lines never trained are not "due" – they are new). */
export const isReviewDue = (p?: LineProgress) => !!p && p.due <= Date.now();

export const NEW_PER_KEY = 'ot.train.newPer';
export const NEW_PER_SIZES = [3, 5, 10] as const;
export function newPerSession(): number {
  const v = Number(localStorage.getItem(NEW_PER_KEY));
  return NEW_PER_SIZES.includes(v as (typeof NEW_PER_SIZES)[number]) ? v : 5;
}

/** What today's training session holds: due reviews plus the few new lines a session adds. */
export function readyCount(reps: Repertoire[], training: Record<string, LineProgress>): number {
  let due = 0;
  let fresh = 0;
  for (const r of reps)
    for (const l of allLines(r.root)) {
      const p = training[trainKey(r.id, l)];
      if (!p) fresh++;
      else if (p.due <= Date.now()) due++;
    }
  return due + Math.min(fresh, newPerSession());
}

/* ---------- lessons ---------- */

export function markChapter(openingId: string, chapterId: string, done: boolean) {
  const cur = state.lessons[openingId] ?? { completed: [], updatedAt: 0 };
  const completed = done
    ? Array.from(new Set([...cur.completed, chapterId]))
    : cur.completed.filter((c) => c !== chapterId);
  commit({
    ...state,
    lessons: { ...state.lessons, [openingId]: { ...cur, completed, lastChapter: chapterId, updatedAt: Date.now() } },
  });
}

export function visitChapter(openingId: string, chapterId: string) {
  const cur = state.lessons[openingId] ?? { completed: [], updatedAt: 0 };
  if (cur.lastChapter === chapterId) return;
  commit({
    ...state,
    lessons: { ...state.lessons, [openingId]: { ...cur, lastChapter: chapterId, updatedAt: Date.now() } },
  });
}

/* ---------- studies ---------- */

/** Returns false if the browser refused to store it (e.g. storage full). */
export function saveStudy(st: Study): boolean {
  commit({ ...state, studies: [...state.studies.filter((x) => x.id !== st.id), st] });
  return storageOk;
}

export function renameStudy(id: string, name: string) {
  commit({ ...state, studies: state.studies.map((s) => (s.id === id ? { ...s, name: name.trim() || s.name } : s)) });
}

export function deleteStudy(id: string) {
  commit({ ...state, studies: state.studies.filter((s) => s.id !== id) });
}

export interface TreeLike {
  san: string;
  comment?: string;
  shapes?: string;
  children: TreeLike[];
}

/** Merge a whole move tree (e.g. from a PGN) into a repertoire in one save. Returns moves added. */
export function mergeTree(id: string, src: TreeLike, maxPlies = 80): number {
  const rep = state.repertoires.find((r) => r.id === id);
  if (!rep) return 0;
  const root = clone(rep.root);
  let added = 0;
  const walk = (from: TreeLike, into: RepNode, depth: number) => {
    if (depth >= maxPlies) return;
    for (const c of from.children) {
      let n = into.children.find((x) => x.san === c.san);
      if (!n) {
        n = { san: c.san, children: [] };
        into.children.push(n);
        added++;
      }
      if (c.comment && !n.comment) n.comment = c.comment;
      if (c.shapes && !n.shapes) n.shapes = c.shapes;
      walk(c, n, depth + 1);
    }
  };
  walk(src, root, 0);
  if (added) updateRep(id, (r) => ({ ...r, root }));
  return added;
}

/* ---------- endgames ---------- */

const egCur = (id: string): EndgameProgress => state.endgames[id] ?? { sections: [], drills: {}, updatedAt: 0 };

export function markEgSection(topicId: string, sectionId: string) {
  const cur = egCur(topicId);
  if (cur.sections.includes(sectionId)) return;
  commit({ ...state, endgames: { ...state.endgames, [topicId]: { ...cur, sections: [...cur.sections, sectionId], updatedAt: Date.now() } } });
}

export function recordEgDrill(topicId: string, drillId: string, result: { solved: boolean; clean: boolean }) {
  const cur = egCur(topicId);
  const d = cur.drills[drillId] ?? { solved: false, clean: false, attempts: 0, lastAt: 0 };
  const next: DrillProgress = { solved: d.solved || result.solved, clean: d.clean || result.clean, attempts: d.attempts + 1, lastAt: Date.now() };
  commit({ ...state, endgames: { ...state.endgames, [topicId]: { ...cur, drills: { ...cur.drills, [drillId]: next }, updatedAt: Date.now() } } });
}

/* ---------- misc ---------- */

export function markSeeded(reps: Repertoire[]) {
  commit({ ...state, repertoires: [...state.repertoires, ...reps], seeded: true });
}

/** The parts of your progress that can be cleared on their own. */
export type StorePart = 'repertoire' | 'studies' | 'lessons' | 'endgames' | 'puzzles' | 'mistakes';

/** Clear some parts and keep the rest. Clearing the repertoire also clears its training progress. */
export function clearParts(parts: StorePart[]) {
  const e = empty();
  const has = (p: StorePart) => parts.includes(p);
  commit({
    ...state,
    repertoires: has('repertoire') ? [] : state.repertoires,
    training: has('repertoire') ? {} : state.training,
    studies: has('studies') ? [] : state.studies,
    lessons: has('lessons') ? {} : state.lessons,
    endgames: has('endgames') ? {} : state.endgames,
    puzzles: has('puzzles') ? e.puzzles : state.puzzles,
    mistakes: has('mistakes') ? [] : state.mistakes,
    // Don't put the example repertoires back after you've cleared yours.
    seeded: true,
  });
}

export function importState(s: AppState) {
  commit({ ...empty(), ...s, puzzles: { ...emptyPuzzles(), ...(s.puzzles ?? {}) }, version: 1 });
}

/** Puzzle progress lives in the main state so it's part of the backup file. */
export function updatePuzzles(fn: (p: PuzzleState) => PuzzleState) {
  commit({ ...state, puzzles: fn(state.puzzles) });
}

/** Add mistakes found in your games; ones already saved keep their progress. */
export function saveMistakes(found: MistakeCard[]): number {
  const have = new Map(state.mistakes.map((m) => [m.id, m]));
  let added = 0;
  for (const m of found) {
    const old = have.get(m.id);
    if (old) have.set(m.id, { ...old, times: Math.max(old.times, m.times), at: Math.max(old.at, m.at) });
    else {
      have.set(m.id, m);
      added++;
    }
  }
  commit({ ...state, mistakes: [...have.values()] });
  return added;
}

export function recordMistake(id: string, ok: boolean) {
  const now = Date.now();
  commit({
    ...state,
    mistakes: state.mistakes.map((m) => {
      if (m.id !== id) return m;
      const box = ok ? Math.min(5, m.box + 1) : 0;
      return { ...m, box, due: ok ? now + INTERVALS[box] : now + 10 * 60 * 1000, tries: m.tries + 1, fixed: m.fixed + (ok ? 1 : 0) };
    }),
  });
}

export function deleteMistake(id: string) {
  commit({ ...state, mistakes: state.mistakes.filter((m) => m.id !== id) });
}

export const dueMistakes = (ms: MistakeCard[]) => ms.filter((m) => m.due <= Date.now());
