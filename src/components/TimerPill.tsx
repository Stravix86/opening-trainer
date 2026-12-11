import { useEffect, useState } from 'react';
import { Icon, toast } from './ui';
import { finishTimer, pauseTimer, resumeTimer, timerLeft, useTrainLog } from '../lib/trainLog';
import { playSound } from '../lib/sound';

export const clockText = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Ends the session timer when it runs out (mounted once, in the app shell). */
export function TimerWatcher() {
  const { timer } = useTrainLog();
  useEffect(() => {
    if (!timer?.endsAt) return;
    const check = () => {
      if (timerLeft(timer) > 0) return false;
      finishTimer();
      playSound('complete');
      toast(`Time’s up – ${timer.minutes} minutes of training done. Nice work!`, { action: { label: 'See your progress', href: '#/train' } });
      return true;
    };
    if (check()) return;
    const t = setInterval(() => check() && clearInterval(t), 1000);
    return () => clearInterval(t);
  }, [timer]);
  return null;
}

/** The running session timer: tap to pause or carry on. Hidden when no timer is set. */
export function TimerPill({ compact }: { compact?: boolean }) {
  const { timer } = useTrainLog();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!timer?.endsAt) return;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [timer]);
  if (!timer) return null;
  const running = !!timer.endsAt;
  return (
    <button
      className={`timer-pill ${running ? 'running' : 'paused'} ${compact ? 'compact' : ''}`}
      onClick={running ? pauseTimer : resumeTimer}
      title={running ? 'Pause the training timer' : 'Carry on with the training timer'}
      aria-label={`Training timer ${clockText(timerLeft(timer))} left – ${running ? 'pause' : 'resume'}`}
    >
      <Icon name={running ? 'clock' : 'play'} size={14} />
      <span className="mono">{clockText(timerLeft(timer))}</span>
    </button>
  );
}

