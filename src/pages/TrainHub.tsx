import { useMemo, useState } from 'react';
import { AREA_PIECE, Button, Icon, PieceIcon } from '../components/ui';
import { TimerPill, clockText } from '../components/TimerPill';
import { achievements } from '../lib/achievements';
import { useActivities } from '../lib/resume';
import { dueMistakes, readyCount, useStore, getState } from '../lib/store';
import {
  AREAS,
  AREA_LABEL,
  areaSeconds,
  levelFor,
  daySecs,
  fmtDuration,
  lastDays,
  setGoal,
  startTimer,
  stopTimer,
  streak,
  timerLeft,
  todaySeconds,
  totalSeconds,
  useTrainLog,
  type Area,
} from '../lib/trainLog';
import { TOPICS } from '../data/endgames';
import { topicStatus } from './Endgames';
import { dueReviews } from '../lib/puzzles';

const GOALS = [10, 15, 30, 60];
const TIMERS = [10, 15, 30, 60];

function ago(t: number): string {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : h < 48 ? 'yesterday' : `${Math.round(h / 24)} days ago`;
}

function Ring({ value }: { value: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" className="goal-ring" aria-hidden>
      <circle cx="32" cy="32" r={r} className="gr-bg" />
      <circle cx="32" cy="32" r={r} className="gr-fg" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, value))} />
    </svg>
  );
}

interface AreaCard {
  area: Area;
  icon: string;
  title: string;
  text: string;
  href: string;
  status?: string;
  hot?: boolean;
  more?: { label: string; href: string }[];
}

export function TrainHub() {
  const log = useTrainLog();
  const s = useStore((x) => x);
  const acts = useActivities();
  const [allAch, setAllAch] = useState(false);

  const ready = readyCount(s.repertoires, s.training);
  const lines = s.repertoires.reduce((a, r) => a + (r.root.children.length ? 1 : 0), 0);
  const pzDue = dueReviews(s.puzzles).length;
  const mkDue = dueMistakes(s.mistakes).length;
  const egNext = TOPICS.find((t) => !topicStatus(t, s.endgames[t.id]).mastered);
  const egDone = TOPICS.filter((t) => topicStatus(t, s.endgames[t.id]).mastered).length;
  const today = todaySeconds(log);
  const goalPct = today / (log.goalMin * 60);
  const days = streak(log);
  const week = areaSeconds(log, 7);
  const all = areaSeconds(log);
  const days7 = lastDays(7);
  const maxDay = Math.max(log.goalMin * 60 * 1.25, ...days7.map((d) => daySecs(log, d.key)) ) * 1.05;
  const ach = useMemo(() => achievements(getState(), log), [log, s]);
  const got = ach.filter((a) => a.done);
  const next = ach.filter((a) => !a.done).sort((a, b) => b.have / b.need - a.have / a.need);

  const cards: AreaCard[] = [
    {
      area: 'openings',
      icon: 'tree',
      title: 'Opening lines',
      text: 'Play your saved lines from memory, a few at a time.',
      href: '#/train/lines',
      status: !lines ? 'Save an opening first' : ready ? `${ready} ready today` : 'All caught up',
      hot: ready > 0,
      more: [{ label: 'Play a bot', href: '#/play' }],
    },
    {
      area: 'tactics',
      icon: 'puzzle',
      title: 'Tactics',
      text: 'Puzzles at your level – forks, pins, mates.',
      href: '#/puzzles/play?mode=rated',
      status: `Rating ${s.puzzles.rating}${pzDue ? ` · ${pzDue} misses to fix` : ''}`,
      more: pzDue ? [{ label: 'Fix my misses', href: '#/puzzles/play?mode=review' }] : [{ label: 'By theme', href: '#/puzzles/themes' }],
    },
    {
      area: 'calculation',
      icon: 'brain',
      title: 'Calculation',
      text: 'See further ahead: picture the board and find the tactic.',
      href: '#/puzzles/blind',
      status: 'Blind tactics',
      more: [{ label: 'Long puzzles', href: '#/puzzles/play?mode=calc' }],
    },
    {
      area: 'middlegame',
      icon: 'king',
      title: 'Middlegame',
      text: 'Guess the moves of famous games and learn the plans.',
      href: '#/classics',
      status: 'Guess the move',
    },
    {
      area: 'endgames',
      icon: 'flag',
      title: 'Endgames',
      text: 'The endings every player must know, step by step.',
      href: egNext ? `#/endgames/${egNext.id}` : '#/endgames',
      status: `${egDone} of ${TOPICS.length} mastered${egNext ? ` · next: ${egNext.title}` : ''}`,
    },
    {
      area: 'review',
      icon: 'chart',
      title: 'Check your games',
      text: 'Load your Lichess or Chess.com games, see where they leave your repertoire, and retry your own mistakes.',
      href: mkDue ? '#/games/mistakes' : '#/games',
      status: mkDue ? `${mkDue} of your mistakes to retry` : s.mistakes.length ? `${s.mistakes.length} mistakes saved` : 'Opening mistakes',
      hot: mkDue > 0,
      more: s.mistakes.length ? [{ label: 'Check more games', href: '#/games' }] : undefined,
    },
  ];

  // One clear suggestion: lines due first, then mistakes from your games, then puzzle misses, then tactics.
  const suggest = ready > 0 ? cards[0] : mkDue > 0 ? cards[5] : pzDue > 0 ? { ...cards[1], href: '#/puzzles/play?mode=review' } : cards[1];

  return (
    <div className="page train-hub">
      <div className="page-head compact">
        <div>
          <h1>Train</h1>
          <p className="lead">One place to work on every part of your game. Pick an area, or just press Start.</p>
        </div>
      </div>

      <section className="card today-card">
        <div className="today-goal">
          <Ring value={goalPct} />
          <div className="tg-text">
            <span className="kicker">Today</span>
            <strong>
              {Math.floor(today / 60)} / {log.goalMin} min
            </strong>
            <span className="muted small">{goalPct >= 1 ? 'Daily goal reached!' : 'Daily goal'}</span>
          </div>
          <div className={`tg-streak ${days > 0 ? 'on' : ''}`} title="Days in a row you trained">
            <Icon name="flame" size={18} />
            <span>
              <strong>{days}</strong> <span className="muted small">day{days === 1 ? '' : 's'} in a row</span>
            </span>
          </div>
        </div>

        <div className="today-start">
          <a className="btn btn-primary btn-lg today-go" href={suggest.href}>
            <Icon name="play" size={17} />
            <span>
              Start: {suggest.title}
              {suggest.status && <span className="today-go-sub">{suggest.status}</span>}
            </span>
          </a>
          {log.timer ? (
            <div className="today-timer">
              <span className="muted small">Timer</span>
              <TimerPill />
              <span className="muted small">{log.timer.endsAt ? `of ${log.timer.minutes} min` : 'paused'}</span>
              <button className="link small" onClick={stopTimer}>
                Stop
              </button>
            </div>
          ) : (
            <div className="today-timer">
              <span className="muted small">
                <Icon name="clock" size={14} /> Set a timer:
              </span>
              {TIMERS.map((m) => (
                <button key={m} className="chip" onClick={() => startTimer(m)}>
                  {m} min
                </button>
              ))}
            </div>
          )}
        </div>
        {log.timer && timerLeft(log.timer) > 0 && <span className="sr-only">{clockText(timerLeft(log.timer))} left</span>}
      </section>

      {acts.length > 0 && (
        <section className="continue-list">
          <h2 className="home-h2">Continue where you left off</h2>
          {acts.slice(0, 3).map((a) => (
            <a key={a.kind} className="card continue-row" href={a.href}>
              <Icon name="play" size={16} />
              <span className="grow">
                <strong className="clamp-1">{a.title}</strong>
                <span className="muted small clamp-1">
                  {a.detail ? `${a.detail} · ` : ''}
                  {ago(a.at)}
                </span>
              </span>
              <Icon name="right" size={16} />
            </a>
          ))}
        </section>
      )}

      <section>
        <h2 className="home-h2">Train by area</h2>
        <div className="area-grid">
          {cards.map((c) => (
            <div key={c.area} className={`card area-card area-${c.area} ${c.hot ? 'hot' : ''}`}>
              <a className="area-main" href={c.href}>
                <span className="area-icon">
                  <PieceIcon piece={AREA_PIECE[c.area]} size={24} />
                </span>
                <span className="area-text">
                  <strong>{c.title}</strong>
                  <span className="muted small">{c.text}</span>
                  {c.status && <span className="area-status small">{c.status}</span>}
                </span>
                <Icon name="right" size={16} className="area-arrow" />
              </a>
              <div className="area-foot">
                {(() => {
                  const lv = levelFor(all[c.area]);
                  return (
                    <span className="area-level" title={lv.toNext ? `${lv.toNext} more minutes to level ${lv.level + 1}` : 'Top level'}>
                      <b>Level {lv.level}</b>
                      <span className="lvl-bar">
                        <i style={{ transform: `scaleX(${Math.max(0.04, lv.pct)})` }} />
                      </span>
                    </span>
                  );
                })()}
                <span className="muted xsmall grow">{week[c.area] >= 60 ? `${fmtDuration(week[c.area])} this week` : 'Not trained this week'}</span>
                {c.more?.map((m) => (
                  <a key={m.href} className="link xsmall" href={m.href}>
                    {m.label}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card week-card">
        <div className="week-head">
          <h2 className="h3">This week</h2>
          <span className="muted small">
            {fmtDuration(AREAS.reduce((a, x) => a + week[x], 0))} · {fmtDuration(totalSeconds(log))} in total
          </span>
        </div>
        <div className="week-bars" role="img" aria-label="Minutes trained on each of the last 7 days">
          <i className="week-goal" style={{ bottom: `${((log.goalMin * 60) / maxDay) * 100}%` }} title={`Goal: ${log.goalMin} min`} />
          {days7.map((d) => {
            const day = log.days[d.key] ?? {};
            return (
              <div key={d.key} className="wb-col" title={`${d.date.toLocaleDateString()}: ${fmtDuration(daySecs(log, d.key))}`}>
                <div className="wb-stack">
                  {AREAS.map((a) => (day[a] ?? 0) > 0 && <span key={a} className={`wb-seg area-bg-${a}`} style={{ height: `${((day[a] ?? 0) / maxDay) * 100}%` }} />)}
                </div>
                <span className="xsmall muted">{d.label}</span>
              </div>
            );
          })}
        </div>
        <div className="week-legend xsmall">
          {AREAS.map((a) => (
            <span key={a}>
              <i className={`area-bg-${a}`} /> {AREA_LABEL[a]}
            </span>
          ))}
        </div>
        <div className="goal-pick">
          <span className="small muted">Daily goal</span>
          <div className="seg seg-sm">
            {GOALS.map((g) => (
              <button key={g} className={log.goalMin === g ? 'active' : ''} onClick={() => setGoal(g)}>
                {g} min
              </button>
            ))}
          </div>
        </div>
        <p className="xsmall muted no-margin">Time counts while you’re actively training – lessons, lines, puzzles, endgames, games against the bot.</p>
      </section>

      <section className="card ach-card">
        <div className="week-head">
          <h2 className="h3">Achievements</h2>
          {!allAch && <span className="muted xsmall">Your latest, and the closest to unlock</span>}
          <span className="muted small">
            {got.length} of {ach.length}
          </span>
        </div>
        <div className="ach-grid">
          {(allAch ? ach : [...got.slice(-3), ...next.slice(0, 3)]).map((a) => (
            <div key={a.id} className={`ach ${a.done ? 'done' : ''}`} title={a.text}>
              <span className="ach-icon">
                <Icon name={a.done ? a.icon : 'lock'} size={18} />
              </span>
              <span className="ach-text">
                <strong className="small">{a.title}</strong>
                <span className="xsmall muted">{a.text}</span>
                {!a.done && a.need > 1 && (
                  <span className="ach-prog">
                    <i style={{ transform: `scaleX(${a.have / a.need})` }} />
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={() => setAllAch((x) => !x)}>
          {allAch ? 'Show fewer' : `Show all ${ach.length}`}
        </Button>
      </section>
    </div>
  );
}
