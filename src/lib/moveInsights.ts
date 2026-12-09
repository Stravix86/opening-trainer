import type { ExplorerMove, ExplorerResult } from './explorer';
import type { Side } from './chess';

/**
 * Plain-English labels for explorer moves: how popular a move is and how well it scores for the
 * side playing it, compared with the position's average. Only moves with enough games get a
 * verdict on results – a 70% score from 9 games means nothing.
 */
export type InsightTag = 'main' | 'popular' | 'rare' | 'best' | 'good' | 'poor' | 'drawish' | 'few' | 'gem';

export const TAG_LABEL: Record<InsightTag, string> = {
  main: 'Most played',
  popular: 'Popular',
  rare: 'Rare',
  best: 'Best score',
  good: 'Scores well',
  poor: 'Scores badly',
  drawish: 'Drawish',
  few: 'Few games',
  gem: 'Rare gem',
};

export interface MoveInsight {
  tags: InsightTag[];
  text: string;
  score: number; // 0..1 for the side to move
}

const sideWord = (s: Side) => (s === 'w' ? 'White' : 'Black');
const pc = (x: number) => `${Math.round(x * 100)}%`;

export function moveInsights(d: ExplorerResult, mover: Side, minGames: number): Map<string, MoveInsight> {
  const out = new Map<string, MoveInsight>();
  const total = d.moves.reduce((a, m) => a + m.total, 0) || 1;
  const score = (m: { white: number; draws: number; black: number; total: number }) =>
    m.total ? ((mover === 'w' ? m.white : m.black) + m.draws / 2) / m.total : 0.5;
  const avg = score({ white: d.white, draws: d.draws, black: d.black, total: d.white + d.draws + d.black });
  // A move needs real games behind it to count as best: enough in absolute terms and at least 1% of play.
  const enough = (m: ExplorerMove) => m.total >= Math.max(minGames, total * 0.01);
  const reliable = d.moves.filter(enough);
  const ranked = [...reliable].sort((a, b) => score(b) - score(a));
  // Only call a move "best" when it clearly beats the runner-up (by a full percentage point).
  const best = ranked.length > 1 && score(ranked[0]) - score(ranked[1]) >= 0.01 ? ranked[0] : undefined;
  const top = d.moves[0];
  const allGames = d.white + d.draws + d.black || 1;
  const avgDraw = d.draws / allGames;

  for (const m of d.moves) {
    const share = m.total / total;
    const s = score(m);
    const diff = s - avg;
    const tags: InsightTag[] = [];
    const parts: string[] = [];
    const who = sideWord(mover);

    if (m.total < minGames) {
      tags.push('few');
      out.set(m.san, { tags, text: `Only ${m.total} game${m.total === 1 ? '' : 's'} – too few to judge. ${share < 0.05 ? 'A rare try.' : ''}`.trim(), score: s });
      continue;
    }

    const rare = share < 0.05;
    const good = enough(m) && diff >= 0.03;
    // A rare gem: few players choose it, but it clearly outscores the average – by more than
    // chance alone would explain with this many games (one-sided, roughly 95%).
    const noise = Math.sqrt((s * (1 - s)) / m.total);
    const gem = rare && diff >= Math.max(0.04, 1.65 * noise);
    const poor = diff <= -0.04;

    if (m === top && share >= 0.25) tags.push('main');
    else if (share >= 0.15) tags.push('popular');
    if (gem) tags.push('gem');
    else if (rare) tags.push('rare');
    if (m === best && diff > 0.005 && !tags.includes('gem')) tags.push('best');
    else if (good && !tags.includes('gem')) tags.push('good');
    if (poor) tags.push('poor');
    if (m.draws / m.total >= Math.max(0.4, avgDraw + 0.08) && tags.length < 3) tags.push('drawish');

    // popularity
    if (tags.includes('main')) parts.push(`The main move – ${pc(share)} of players choose it.`);
    else if (tags.includes('popular')) parts.push(`A popular choice (${pc(share)}).`);
    else if (rare) parts.push(`Rare – ${share < 0.005 ? 'under 1%' : `only ${pc(share)}`} of players choose it.`);
    else parts.push(`Played in ${pc(share)} of games.`);

    // results for the side to move
    const pts = Math.round(Math.abs(diff) * 100);
    if (tags.includes('gem'))
      parts.push(`Yet ${who} scores ${pc(s)} with it over ${m.total.toLocaleString()} games, ${pts} point${pts === 1 ? '' : 's'} above average – a good surprise weapon.`);
    else if (good || tags.includes('best')) parts.push(`${who} scores ${pc(s)}, ${pts} point${pts === 1 ? "" : "s"} above average${m === best ? ' – the best result here' : ''}.`);
    else if (poor) parts.push(`${who} scores only ${pc(s)}, ${pts} point${pts === 1 ? "" : "s"} below average.`);
    else parts.push(`${who} scores ${pc(s)}, close to the average.`);
    if (tags.includes('drawish')) parts.push(`${pc(m.draws / m.total)} of games are drawn.`);

    out.set(m.san, { tags: tags.slice(0, 3), text: parts.join(' '), score: s });
  }
  return out;
}
