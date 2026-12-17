import { useState } from 'react';
import { Button, Icon, Modal, toast } from './ui';
import { clearParts, getState, useStore, type StorePart } from '../lib/store';
import { getTrainLog, resetTrainLog, useTrainLog } from '../lib/trainLog';
import { clearAllActivity, clearResume, endActivity, useActivities } from '../lib/resume';

/**
 * Start afresh: clear your repertoire, and tick whatever else should go too.
 * Settings and the Lichess sign-in always stay.
 */

type Extra = 'practice' | 'bot' | 'online' | 'other' | 'activity';
type Part = StorePart | Extra;

/** Saved outside the main store: which keys each choice removes. */
const KEYS: Record<Exclude<Extra, 'practice' | 'activity'>, string[]> = {
  bot: ['ot.play.history', 'ot.play.seen'],
  online: ['ot.usernames', 'ot.games.v3', 'ot.scout.recent', 'ot.modelGames.v1'],
  other: ['ot.traps', 'ot.classics.best', 'ot.lessonQuiz', 'ot.quiz.v3', 'ot.quiz.seen', 'ot.pz.blind', 'ot.pz.rated', 'ot.achievements.seen'],
};

function count(key: string): number {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : v ? 1 : 0;
  } catch {
    return 0;
  }
}
/** Unfinished sessions that belong to a part, so "Continue" doesn't offer something that's gone. */
const ACTIVITY: Partial<Record<Part, string[]>> = { repertoire: ['train'], studies: ['study'], endgames: ['endgame'], bot: ['play'], other: ['classic', 'blind'], lessons: ['lesson'] };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function downloadBackup() {
  const blob = new Blob([JSON.stringify({ ...getState(), trainLog: getTrainLog() }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `opening-trainer-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function ClearDataDialog({ onClose, initial = ['repertoire'] }: { onClose: () => void; initial?: Part[] }) {
  const s = useStore((x) => x);
  const log = useTrainLog();
  const acts = useActivities();
  const [pick, setPick] = useState<Set<Part>>(() => new Set(initial));

  const lines = s.repertoires.reduce((n, r) => n + leaves(r.root), 0);
  const practiceDays = Object.keys(log.days).length;
  const options: { id: Part; title: string; detail: string; has: boolean }[] = [
    {
      id: 'repertoire',
      title: 'Your repertoire',
      detail: s.repertoires.length ? `${plural(s.repertoires.length, 'repertoire')}, ${plural(lines, 'line')}, and how well you know each line` : 'Nothing saved',
      has: s.repertoires.length > 0 || Object.keys(s.training).length > 0,
    },
    { id: 'lessons', title: 'Lesson progress', detail: plural(Object.keys(s.lessons).length, 'lesson') + ' started', has: Object.keys(s.lessons).length > 0 },
    { id: 'studies', title: 'Studies', detail: plural(s.studies.length, 'study', 'studies'), has: s.studies.length > 0 },
    {
      id: 'puzzles',
      title: 'Puzzle progress',
      detail: s.puzzles.games ? `Rating ${Math.round(s.puzzles.rating)}, ${plural(Object.keys(s.puzzles.history).length, 'puzzle')} tried, Woodpecker sets` : plural(Object.keys(s.puzzles.history).length, 'puzzle') + ' tried',
      has: Object.keys(s.puzzles.history).length > 0 || s.puzzles.sets.length > 0 || s.puzzles.games > 0,
    },
    { id: 'endgames', title: 'Endgame progress', detail: plural(Object.keys(s.endgames).length, 'endgame') + ' started', has: Object.keys(s.endgames).length > 0 },
    { id: 'mistakes', title: 'Mistakes from your games', detail: plural(s.mistakes.length, 'mistake') + ' to review', has: s.mistakes.length > 0 },
    { id: 'practice', title: 'Practice time and streaks', detail: practiceDays ? `${plural(practiceDays, 'day')} of practice logged` : 'Nothing logged', has: practiceDays > 0 },
    { id: 'bot', title: 'Games against the bot', detail: plural(count('ot.play.history'), 'game'), has: KEYS.bot.some((k) => count(k) > 0) },
    {
      id: 'online',
      title: 'Online accounts and scouting',
      detail: 'Your Lichess / Chess.com names, downloaded games and recent scouts',
      has: KEYS.online.some((k) => count(k) > 0),
    },
    { id: 'other', title: 'Traps, quizzes and other progress', detail: 'Traps learned, quiz answers, classic games, blind tactics', has: KEYS.other.some((k) => count(k) > 0) },
    { id: 'activity', title: '“Continue where you left off”', detail: plural(acts.length, 'unfinished session'), has: acts.length > 0 },
  ];

  const saved = options.filter((o) => o.has);
  const empty = options.filter((o) => !o.has);
  const chosen = saved.filter((o) => pick.has(o.id));
  const allOn = saved.every((o) => pick.has(o.id));
  const toggle = (id: Part) =>
    setPick((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const clear = () => {
    const ids = chosen.map((o) => o.id);
    clearParts(ids.filter((i): i is StorePart => ['repertoire', 'studies', 'lessons', 'endgames', 'puzzles', 'mistakes'].includes(i)));
    if (ids.includes('practice')) resetTrainLog();
    if (ids.includes('activity')) clearAllActivity();
    else
      for (const id of ids)
        for (const kind of ACTIVITY[id] ?? []) {
          endActivity(kind);
          clearResume(kind);
        }
    for (const k of Object.keys(KEYS) as (keyof typeof KEYS)[]) {
      if (!ids.includes(k)) continue;
      for (const key of KEYS[k]) {
        try {
          localStorage.removeItem(key);
        } catch {
          /* ignore */
        }
      }
    }
    toast(ids.length === 1 && ids[0] === 'repertoire' ? 'Repertoire cleared – a fresh start' : `Cleared ${plural(ids.length, 'thing')} – a fresh start`);
    onClose();
  };

  return (
    <Modal
      title="Start afresh"
      onClose={onClose}
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" icon="trash" onClick={clear} disabled={!chosen.length}>
            {!chosen.length ? 'Pick something to clear' : chosen.length === 1 && chosen[0].id === 'repertoire' ? 'Clear my repertoire' : `Clear ${plural(chosen.length, 'thing')}`}
          </Button>
        </>
      }
    >
      <p className="muted small cd-lead">Tick what to clear. Your settings and Lichess sign-in stay.</p>
      <div className="cd-list" role="group" aria-label="What to clear">
        {saved.map((o) => (
          <label key={o.id} className={`cd-opt ${pick.has(o.id) ? 'on' : ''}`}>
            <input type="checkbox" checked={pick.has(o.id)} onChange={() => toggle(o.id)} />
            <span className="grow">
              <strong>{o.title}</strong>
              <span className="muted small block">{o.detail}</span>
            </span>
          </label>
        ))}
        {!saved.length && <p className="muted">There’s nothing saved yet.</p>}
        {empty.length > 0 && <p className="muted xsmall cd-empty">Nothing saved yet: {empty.map((o) => o.title.replace(/^“|”$/g, '')).join(', ')}.</p>}
      </div>
      <div className="cd-foot">
        {saved.length > 1 && (
          <button className="link-btn small" onClick={() => setPick(allOn ? new Set(['repertoire']) : new Set(saved.map((o) => o.id)))}>
            {allOn ? 'Only the repertoire' : 'Tick everything'}
          </button>
        )}
        <span className="grow" />
        <button className="link-btn small" onClick={downloadBackup}>
          <Icon name="download" size={13} /> Download a backup first
        </button>
      </div>
      <p className="cd-warn small">
        <Icon name="alert" size={14} /> This can’t be undone, unless you have a backup.
      </p>
    </Modal>
  );
}

function leaves(n: { children: { children: unknown[] }[] }): number {
  if (!n.children.length) return 0;
  return n.children.reduce((a, c) => a + (c.children.length ? leaves(c as typeof n) : 1), 0);
}
