/**
 * Training time, daily goal, day streak and the optional session timer.
 * Time is counted per area while you're actively training (see useTrainingClock in App) and kept in
 * this browser under its own key; the backup file includes it.
 */
import { useSyncExternalStore } from 'react';

export type Area = 'openings' | 'tactics' | 'calculation' | 'middlegame' | 'endgames' | 'review';
export const AREA_LABEL: Record<Area, string> = {
  openings: 'Openings',
  tactics: 'Tactics',
  calculation: 'Calculation',
  middlegame: 'Middlegame',
  endgames: 'Endgames',
  review: 'Game review',
};
export const AREAS = Object.keys(AREA_LABEL) as Area[];

export interface TimerState {
  minutes: number;
  /** When it ends while running; null while paused. */
  endsAt: number | null;
  /** Milliseconds left when paused. */
  left: number;
}
export interface TrainLog {
  days: Record<string, Partial<Record<Area, number>>>; // seconds per area, by local date
  goalMin: number;
  timer: TimerState | null;
  timersDone: number;
}

const KEY = 'ot.trainlog.v1';
const empty = (): TrainLog => ({ days: {}, goalMin: 15, timer: null, timersDone: 0 });

function load(): TrainLog {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    return empty();
  }
}

let log: TrainLog = load();
const listeners = new Set<() => void>();
function commit(next: TrainLog) {
  log = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    /* storage full or blocked */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useTrainLog = () => useSyncExternalStore(subscribe, () => log);
export const getTrainLog = () => log;
/** Forget practice time and streaks; your daily goal stays. */
export const resetTrainLog = () => commit({ ...empty(), goalMin: log.goalMin });
export function importTrainLog(l: unknown) {
  if (l && typeof l === 'object' && 'days' in l) commit({ ...empty(), ...(l as TrainLog) });
}

export function dayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const daySeconds = (l: TrainLog, k: string) => Object.values(l.days[k] ?? {}).reduce((a, b) => a + (b ?? 0), 0);

export function addTime(area: Area, seconds: number) {
  const k = dayKey();
  const day = { ...(log.days[k] ?? {}) };
  day[area] = (day[area] ?? 0) + seconds;
  commit({ ...log, days: { ...log.days, [k]: day } });
}
export const setGoal = (goalMin: number) => commit({ ...log, goalMin });

/* ---------- derived numbers ---------- */
export const todaySeconds = (l: TrainLog) => daySeconds(l, dayKey());
export const totalSeconds = (l: TrainLog) => Object.keys(l.days).reduce((a, k) => a + daySeconds(l, k), 0);
export function areaSeconds(l: TrainLog, days = 0): Record<Area, number> {
  const out = Object.fromEntries(AREAS.map((a) => [a, 0])) as Record<Area, number>;
  const keys = days ? lastDays(days).map((d) => d.key) : Object.keys(l.days);
  for (const k of keys) for (const a of AREAS) out[a] += l.days[k]?.[a] ?? 0;
  return out;
}
/** The last n days, oldest first. */
export function lastDays(n: number): { key: string; label: string; date: Date }[] {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push({ key: dayKey(d), label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), date: d });
  }
  return out;
}
export const daySecs = daySeconds;
const MIN_DAY = 60; // a day counts for the streak after a minute of training
/** Days in a row with training, ending today (or yesterday, if today hasn't started yet). */
export function streak(l: TrainLog): number {
  const d = new Date();
  if (daySeconds(l, dayKey(d)) < MIN_DAY) d.setDate(d.getDate() - 1);
  let n = 0;
  while (daySeconds(l, dayKey(d)) >= MIN_DAY) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
export function bestStreak(l: TrainLog): number {
  const keys = Object.keys(l.days).filter((k) => daySeconds(l, k) >= MIN_DAY).sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const k of keys) {
    const [y, m, dd] = k.split('-').map(Number);
    const d = new Date(y, m - 1, dd);
    run = prev && Math.round((d.getTime() - prev.getTime()) / 86400000) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}
export const goalDays = (l: TrainLog) => Object.keys(l.days).filter((k) => daySeconds(l, k) >= l.goalMin * 60).length;

export function fmtDuration(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/* ---------- session timer ---------- */
export const timerLeft = (t: TimerState | null) => (!t ? 0 : t.endsAt ? Math.max(0, t.endsAt - Date.now()) : t.left);
export const startTimer = (minutes: number) => commit({ ...log, timer: { minutes, endsAt: Date.now() + minutes * 60000, left: minutes * 60000 } });
export function pauseTimer() {
  const t = log.timer;
  if (t?.endsAt) commit({ ...log, timer: { ...t, endsAt: null, left: timerLeft(t) } });
}
export function resumeTimer() {
  const t = log.timer;
  if (t && !t.endsAt) commit({ ...log, timer: { ...t, endsAt: Date.now() + t.left } });
}
export const stopTimer = () => commit({ ...log, timer: null });
export const finishTimer = () => commit({ ...log, timer: null, timersDone: log.timersDone + 1 });

/** Levels for each area, from all the time you've spent on it. Early levels come quickly. */
const LEVEL_MIN = [0, 10, 30, 60, 120, 240, 420, 660, 960, 1440, 2100, 3000];
export function levelFor(seconds: number): { level: number; pct: number; toNext: number | null } {
  const min = seconds / 60;
  let i = 0;
  while (i + 1 < LEVEL_MIN.length && min >= LEVEL_MIN[i + 1]) i++;
  const next = LEVEL_MIN[i + 1];
  if (next === undefined) return { level: i + 1, pct: 1, toNext: null };
  return { level: i + 1, pct: (min - LEVEL_MIN[i]) / (next - LEVEL_MIN[i]), toNext: Math.ceil(next - min) };
}
