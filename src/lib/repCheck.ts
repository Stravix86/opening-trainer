import type { Side } from './chess';
import type { Game } from './games';
import type { RepNode, Repertoire } from './store';

/** Where one of your games left your repertoire. */
export interface Deviation {
  key: string;
  color: Side;
  /** 'you' = you played something else than your prep; 'them' = they played a move your prep doesn't cover. */
  who: 'you' | 'them';
  /** Moves before the deviation. */
  line: string[];
  played: string;
  /** What the repertoire has here. */
  expected: string[];
  repId: string;
  repName: string;
  games: Game[];
}

export interface RepReport {
  /** Games played with your repertoire (a colour you have one for, and your first move from it). */
  checked: number;
  /** Games where your very first move was another opening. */
  other: number;
  /** Games that followed your prep until it ran out (or the downloaded moves did). */
  followed: number;
  youLeft: number;
  theyLeft: number;
  /** Average number of your own moves played from your repertoire. */
  avgDepth: number;
  deviations: Deviation[];
}

export function checkRepertoire(games: Game[], reps: Repertoire[]): RepReport {
  const bySide: Record<Side, Repertoire[]> = {
    w: reps.filter((r) => r.side === 'w' && r.root.children.length),
    b: reps.filter((r) => r.side === 'b' && r.root.children.length),
  };
  const groups = new Map<string, Deviation>();
  let checked = 0;
  let other = 0;
  let followed = 0;
  let youLeft = 0;
  let theyLeft = 0;
  let depthSum = 0;
  for (const g of games) {
    const mine = bySide[g.color];
    if (!mine.length) continue;
    let at: { rep: Repertoire; node: RepNode }[] = mine.map((rep) => ({ rep, node: rep.root }));
    let ply = 0;
    let off = false;
    for (; ply < g.sans.length; ply++) {
      const kids = at.flatMap((a) => a.node.children);
      if (!kids.length) break; // the repertoire ends here
      const next = at.flatMap((a) => a.node.children.filter((c) => c.san === g.sans[ply]).map((node) => ({ rep: a.rep, node })));
      if (next.length) {
        at = next;
        continue;
      }
      off = true;
      const yours = (ply % 2 === 0 ? 'w' : 'b') === g.color;
      // Your first move wasn't in your repertoire: you chose another opening, nothing was forgotten.
      if (yours && ply < 2) break;
      if (yours) youLeft++;
      else theyLeft++;
      const line = g.sans.slice(0, ply);
      const key = `${g.color}|${line.join(' ')}|${g.sans[ply]}`;
      const old = groups.get(key);
      if (old) old.games.push(g);
      else {
        const home = at.find((a) => a.node.children.length) ?? at[0];
        groups.set(key, {
          key,
          color: g.color,
          who: yours ? 'you' : 'them',
          line,
          played: g.sans[ply],
          expected: [...new Set(kids.map((k) => k.san))],
          repId: home.rep.id,
          repName: home.rep.name,
          games: [g],
        });
      }
      break;
    }
    const yoursAt = (ply % 2 === 0 ? 'w' : 'b') === g.color;
    if (off && yoursAt && ply < 2) {
      other++;
      continue;
    }
    checked++;
    if (!off) followed++;
    depthSum += Math.ceil((g.color === 'w' ? ply : ply - 1) / 2);
  }
  const deviations = [...groups.values()].sort((a, b) => b.games.length - a.games.length || a.line.length - b.line.length);
  return { checked, other, followed, youLeft, theyLeft, avgDepth: checked ? depthSum / checked : 0, deviations };
}
