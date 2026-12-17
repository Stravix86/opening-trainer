/**
 * Keep your place. Screens save where you are (the line, the move, the game) so leaving – with the
 * Back button, a tab, or closing the app – and coming back picks up exactly there. The most recent
 * activity is also shown as "Continue where you left off" on the Train and home pages.
 */
import { useSyncExternalStore } from 'react';

const PREFIX = 'ot.resume.';
const DAY = 86400000;

export function readResume<T>(key: string, maxAgeMs = 3 * DAY): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const { at, v } = JSON.parse(raw) as { at: number; v: T };
    if (Date.now() - at > maxAgeMs) {
      localStorage.removeItem(PREFIX + key);
      return null;
    }
    return v;
  } catch {
    return null;
  }
}
export function writeResume<T>(key: string, v: T) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), v }));
  } catch {
    /* ignore */
  }
}
export function clearResume(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

/* ---------- "Continue where you left off" ---------- */
export interface Activity {
  /** One activity per kind, so the list stays short: lesson, train, play, puzzles, endgame, classic, blind. */
  kind: string;
  title: string;
  detail?: string;
  href: string;
  at: number;
}
const ACT_KEY = 'ot.activity';
let acts: Activity[] = (() => {
  try {
    return JSON.parse(localStorage.getItem(ACT_KEY) || '[]') as Activity[];
  } catch {
    return [];
  }
})();
const subs = new Set<() => void>();
function save() {
  try {
    localStorage.setItem(ACT_KEY, JSON.stringify(acts));
  } catch {
    /* ignore */
  }
  subs.forEach((s) => s());
}
export function noteActivity(a: Omit<Activity, 'at'>) {
  const prev = acts.find((x) => x.kind === a.kind);
  if (prev && prev.href === a.href && prev.title === a.title && prev.detail === a.detail && Date.now() - prev.at < 60000) return;
  acts = [{ ...a, at: Date.now() }, ...acts.filter((x) => x.kind !== a.kind)].slice(0, 6);
  save();
}
/** Call when an activity is finished or ended on purpose, so it isn't offered again. */
export function endActivity(kind: string) {
  if (!acts.some((x) => x.kind === kind)) return;
  acts = acts.filter((x) => x.kind !== kind);
  save();
}
/** Forget every unfinished session and "Continue where you left off" entry. */
export function clearAllActivity() {
  acts = [];
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
  save();
}
const subscribe = (s: () => void) => {
  subs.add(s);
  return () => subs.delete(s);
};
/** Recent unfinished activities, newest first (last 3 days). */
export function useActivities(): Activity[] {
  const all = useSyncExternalStore(subscribe, () => acts);
  return all.filter((a) => Date.now() - a.at < 3 * DAY);
}
