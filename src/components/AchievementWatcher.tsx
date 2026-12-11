import { useEffect } from 'react';
import { toast } from './ui';
import { useTrainLog } from '../lib/trainLog';
import { useStore } from '../lib/store';
import { achievements } from '../lib/achievements';
import { celebrate } from '../lib/celebrate';

/** Shows a toast and a burst of colour the moment you unlock an achievement. */
export function AchievementWatcher() {
  const s = useStore((x) => x);
  const log = useTrainLog();
  useEffect(() => {
    // Wait for things to settle (a solved puzzle saves several times) before checking.
    const t = setTimeout(() => {
      const done = achievements(s, log).filter((a) => a.done);
      let seen: string[] | null = null;
      try {
        seen = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null');
      } catch {
        /* ignore */
      }
      const save = (ids: string[]) => {
        try {
          localStorage.setItem(SEEN_KEY, JSON.stringify(ids));
        } catch {
          /* ignore */
        }
      };
      // First run: what you already have isn't news.
      if (!seen) return save(done.map((a) => a.id));
      const fresh = done.filter((a) => !seen!.includes(a.id));
      if (!fresh.length) return;
      save([...seen, ...fresh.map((a) => a.id)]);
      toast(fresh.length === 1 ? `Achievement unlocked: ${fresh[0].title}. ${fresh[0].text}.` : `${fresh.length} achievements unlocked: ${fresh.map((a) => a.title).join(', ')}.`, {
        tone: 'ok',
        action: { label: 'See all', href: '#/train' },
      });
      setTimeout(() => celebrate('big', document.querySelector('.toasts')), 150);
    }, 1500);
    return () => clearTimeout(t);
  }, [s, log]);
  return null;
}
const SEEN_KEY = 'ot.achievements.seen';
