import { useEffect, useState } from 'react';
import { fenAfter, type Side } from './chess';
import { ExplorerError, fetchExplorer, sourceKey, type ExplorerResult, type ExplorerSource } from './explorer';

/**
 * How often a line actually happens: the chance that opponents play into it,
 * found by multiplying the share of games in which they chose each of their
 * moves (from the Lichess explorer). Your own moves don't count – you choose them.
 */
export interface LineFreq {
  /** 0–1 chance the opponent's moves follow this line; null while unknown. */
  reach: number | null;
  /** The opponent move that makes this line rare (least played), if any. */
  rarest?: { ply: number; san: string; share: number };
  /** True when the database ran out of games before the line ended. */
  partial: boolean;
}

const MIN_GAMES = 20;

export function useLineFrequencies(lines: string[][], side: Side, src: ExplorerSource, enabled: boolean) {
  const [freqs, setFreqs] = useState<Record<string, LineFreq>>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const linesKey = lines.map((l) => l.join(' ')).join('|');

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setError(null);
    (async () => {
      // Every position where the opponent is to move, shared between lines.
      const need = new Set<string>();
      for (const l of lines)
        for (let i = 0; i < l.length; i++) if ((i % 2 === 0 ? 'w' : 'b') !== side) need.add(l.slice(0, i).join(' '));
      const total = need.size;
      let done = 0;
      setProgress({ done, total });
      const stats = new Map<string, { total: number; moves: Map<string, number> } | null>();
      const get = async (prefix: string) => {
        if (stats.has(prefix)) return stats.get(prefix)!;
        let r: ExplorerResult | undefined;
        for (let a = 0; !r; a++) {
          try {
            r = await fetchExplorer(fenAfter(prefix ? prefix.split(' ') : []), src);
          } catch (e) {
            if (!(e instanceof ExplorerError && e.kind === 'rate-limited') || a >= 6 || !alive) throw e;
            await new Promise((res) => setTimeout(res, 8000));
          }
        }
        const v = { total: r.total, moves: new Map(r.moves.map((m) => [m.san, m.total])) };
        stats.set(prefix, v);
        if (alive) setProgress({ done: ++done, total });
        return v;
      };
      const out: Record<string, LineFreq> = {};
      try {
        for (const l of lines) {
          let reach = 1;
          let partial = false;
          let rarest: LineFreq['rarest'];
          for (let i = 0; i < l.length; i++) {
            if ((i % 2 === 0 ? 'w' : 'b') === side) continue;
            const st = await get(l.slice(0, i).join(' '));
            if (!alive) return;
            if (st.total < MIN_GAMES) {
              partial = true;
              break;
            }
            const share = (st.moves.get(l[i]) ?? 0) / st.total;
            reach *= share;
            if (!rarest || share < rarest.share) rarest = { ply: i, san: l[i], share };
          }
          out[l.join(' ')] = { reach, rarest, partial };
          if (alive) setFreqs({ ...out });
        }
        if (alive) setProgress(null);
      } catch (e) {
        if (alive) {
          setError(e instanceof Error ? e.message : String(e));
          setProgress(null);
        }
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, linesKey, side, sourceKey(src)]);

  return { freqs, progress, error };
}

/**
 * Plain-English label for a line, judged by its least-played opponent move: a line is only
 * as "normal" as its weirdest step. (The overall reach naturally shrinks the deeper a line goes.)
 */
export function freqLabel(f: LineFreq): { label: string; tone: 'good' | 'neutral' | 'warn' } {
  const s = f.rarest?.share ?? 1;
  if (s >= 0.25) return { label: 'Main line', tone: 'good' };
  if (s >= 0.1) return { label: 'Common', tone: 'good' };
  if (s >= 0.03) return { label: 'Occasional', tone: 'neutral' };
  return { label: 'Rare', tone: 'warn' };
}

export const pctText = (x: number) => (x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : '<0.1%');
