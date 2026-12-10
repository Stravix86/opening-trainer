import { useEffect, useState } from 'react';
import { fenAfter, type Side } from './chess';
import { ExplorerError, fetchExplorer, sourceKey, type ExplorerSource } from './explorer';

/**
 * How real players choose at each of the opponent's moves along a line: the share of games
 * in which the move in the line was played, and the most popular move there. Used by the traps
 * to show that the opponent reaches the trap through moves people actually play.
 */
export interface OppChoice {
  ply: number;
  san: string;
  /** 0–1 share of games with this move; null when the database has too few games here. */
  share: number | null;
  total: number;
  top?: { san: string; share: number };
  /** 1 = the most played move here. */
  rank?: number;
}

const MIN_GAMES = 20;

export function useOpponentChoices(sans: string[], victim: Side, upto: number, src: ExplorerSource, enabled = true) {
  const [choices, setChoices] = useState<OppChoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = sans.slice(0, upto + 1).join(' ');

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setChoices([]);
    setError(null);
    setLoading(true);
    (async () => {
      const out: OppChoice[] = [];
      try {
        for (let i = 0; i <= upto && i < sans.length; i++) {
          if ((i % 2 === 0 ? 'w' : 'b') !== victim) continue;
          let r;
          for (let a = 0; !r; a++) {
            try {
              r = await fetchExplorer(fenAfter(sans.slice(0, i)), src);
            } catch (e) {
              // Be polite: on a rate limit wait a full minute before one more try.
              if (!(e instanceof ExplorerError && e.kind === 'rate-limited') || a >= 1 || !alive) throw e;
              await new Promise((res) => setTimeout(res, 60000));
            }
          }
          if (!alive) return;
          const total = r.moves.reduce((s, m) => s + m.total, 0);
          const idx = r.moves.findIndex((m) => m.san === sans[i]);
          const top = r.moves[0];
          out.push({
            ply: i,
            san: sans[i],
            total,
            share: total >= MIN_GAMES ? (idx >= 0 ? r.moves[idx].total / total : 0) : null,
            top: top && total >= MIN_GAMES ? { san: top.san, share: top.total / total } : undefined,
            rank: idx >= 0 ? idx + 1 : undefined,
          });
          setChoices([...out]);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, victim, upto, sourceKey(src), enabled]);

  return { choices, loading, error };
}

export const sharePct = (x: number) => (x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.01 ? `${(x * 100).toFixed(1)}%` : x > 0 ? 'under 1%' : '0%');

/** One sentence about how natural an opponent move is. */
export function choiceText(c: OppChoice, isMistake: boolean, who: string): string | null {
  if (c.share === null) return `Too few games in this position to say how often ${who} choose this.`;
  if (isMistake) {
    if (c.share === 0) return `Rare in this database – but when it happens, you’ll know what to do.`;
    return `${sharePct(c.share)} of ${who} fall for it here${c.rank === 1 ? ' – it is the most played move!' : '.'}`;
  }
  if (c.rank === 1) return `The most common move here: ${sharePct(c.share)} of ${who} play it.`;
  if (c.share >= 0.15) return `A common move: ${sharePct(c.share)} of ${who} play it (most play ${c.top?.san}, ${sharePct(c.top?.share ?? 0)}).`;
  return `Less common: ${sharePct(c.share)} of ${who} play it. Most play ${c.top?.san} (${sharePct(c.top?.share ?? 0)}).`;
}
