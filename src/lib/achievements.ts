/** Achievements, worked out from what's already saved – nothing extra to store or lose. */
import { allLines, mastery, trainKey, type AppState } from './store';
import { AREAS, areaSeconds, bestStreak, goalDays, totalSeconds, type TrainLog } from './trainLog';
import { TOPICS } from '../data/endgames';
import { topicStatus } from '../pages/Endgames';

export interface Achievement {
  id: string;
  title: string;
  text: string;
  icon: string;
  have: number;
  need: number;
  done: boolean;
}

function botWins(): number {
  try {
    const h = JSON.parse(localStorage.getItem('ot.play.history') || '[]') as { result: string }[];
    return h.filter((g) => g.result === 'win').length;
  } catch {
    return 0;
  }
}

export function achievements(s: AppState, log: TrainLog): Achievement[] {
  const hours = totalSeconds(log) / 3600;
  const best = bestStreak(log);
  let known = 0;
  for (const r of s.repertoires) for (const l of allLines(r.root)) if (mastery(s.training[trainKey(r.id, l)]) === 'known') known++;
  const chapters = Object.values(s.lessons).reduce((a, l) => a + l.completed.length, 0);
  const clean = Object.values(s.puzzles.history).filter((h) => h.ok).length;
  const egMastered = TOPICS.filter((t) => topicStatus(t, s.endgames[t.id]).mastered).length;
  const cycles = s.puzzles.sets.reduce((a, w) => a + w.cycles.filter((c) => c.finishedAt).length, 0);
  const week = areaSeconds(log, 7);
  const allRound = AREAS.filter((a) => week[a] >= 60).length;
  const ratedPz = s.puzzles.games >= 20 ? s.puzzles.rating : 0;
  const wins = botWins();

  const A = (id: string, icon: string, title: string, text: string, have: number, need: number): Achievement => ({
    id,
    icon,
    title,
    text,
    have: Math.min(have, need),
    need,
    done: have >= need,
  });
  return [
    A('first', 'play', 'First steps', 'Train for your first minute', totalSeconds(log) / 60, 1),
    A('streak3', 'flame', 'On a roll', 'Train 3 days in a row', best, 3),
    A('streak7', 'flame', 'A full week', 'Train 7 days in a row', best, 7),
    A('streak30', 'flame', 'Habit formed', 'Train 30 days in a row', best, 30),
    A('goal7', 'target', 'Goal getter', 'Reach your daily goal on 7 days', goalDays(log), 7),
    A('timer', 'clock', 'On the clock', 'Finish a timed training session', log.timersDone, 1),
    A('timer10', 'clock', 'Time keeper', 'Finish 10 timed sessions', log.timersDone, 10),
    A('hour1', 'clock', 'One hour in', 'Train for 1 hour in total', hours, 1),
    A('hour10', 'clock', 'Ten hours', 'Train for 10 hours in total', hours, 10),
    A('hour50', 'trophy', 'Fifty hours', 'Train for 50 hours in total', hours, 50),
    A('allround', 'layers', 'All-rounder', 'Train every area in one week', allRound, AREAS.length),
    A('lesson1', 'book', 'First lesson', 'Finish a lesson chapter', chapters, 1),
    A('lesson25', 'book', 'Bookworm', 'Finish 25 lesson chapters', chapters, 25),
    A('lines10', 'tree', 'Memory bank', 'Know 10 opening lines well', known, 10),
    A('lines50', 'tree', 'Walking book', 'Know 50 opening lines well', known, 50),
    A('pz50', 'puzzle', 'Tactician', 'Solve 50 puzzles cleanly', clean, 50),
    A('pz500', 'puzzle', 'Pattern hunter', 'Solve 500 puzzles cleanly', clean, 500),
    A('pz1800', 'trophy', 'Sharp eye', 'Reach a puzzle rating of 1800', ratedPz, 1800),
    A('woodpecker', 'retry', 'Woodpecker', 'Finish a Woodpecker cycle', cycles, 1),
    A('eg5', 'flag', 'Endgame basics', 'Master 5 endgames', egMastered, 5),
    A('egAll', 'crown', 'Endgame expert', `Master all ${TOPICS.length} endgames`, egMastered, TOPICS.length),
    A('bot1', 'king', 'First win', 'Beat a bot', wins, 1),
    A('bot10', 'king', 'Bot slayer', 'Beat bots 10 times', wins, 10),
  ];
}
