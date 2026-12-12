import { Chess } from 'chess.js';
import { formatLine, positionKey, START_FEN, type Side } from './chess';
import { familyName, type Game, type Site } from './games';
import { TRAPS, type Trap } from '../data/traps';
import type { RepNode, Repertoire } from './store';

/**
 * Opponent Scout: turns someone's recent games into plain-language findings.
 * Everything is counted from their games; wording replaces numbers wherever it can.
 */

export const otherSide = (s: Side): Side => (s === 'w' ? 'b' : 'w');

/* ---------------- words instead of numbers ---------------- */

export function oftenWord(share: number): string {
  if (share >= 0.8) return 'Almost always';
  if (share >= 0.5) return 'Usually';
  if (share >= 0.25) return 'Often';
  if (share >= 0.1) return 'Sometimes';
  return 'Rarely';
}

/** "most", "about half", … of something. */
export function portion(x: number): string {
  if (x >= 0.85) return 'almost all';
  if (x >= 0.6) return 'most';
  if (x >= 0.4) return 'about half';
  if (x >= 0.28) return 'about a third';
  if (x >= 0.18) return 'about a quarter';
  if (x >= 0.06) return 'a few';
  return 'hardly any';
}

export type Form = 'strong' | 'even' | 'weak' | 'few';
export function formOf(score: number, n: number): Form {
  if (n < 4) return 'few';
  if (score >= 0.6) return 'strong';
  if (score <= 0.42) return 'weak';
  return 'even';
}
/** From the scout's point of view: "weak" for them is good news for you. */
export const FORM_LABEL: Record<Form, string> = { strong: 'Does well', even: 'Holds even', weak: 'Struggles', few: 'Few games' };

/* ---------------- their moves, position by position ---------------- */

export interface TreeMove {
  san: string;
  n: number;
  /** The scouted player's points from these games. */
  pts: number;
}
/** positionKey → moves played there (by either side) in games where the player had `color`. */
export type MoveIndex = Map<string, Map<string, { n: number; pts: number }>>;

export function moveIndex(games: Game[], color: Side): MoveIndex {
  const idx: MoveIndex = new Map();
  for (const g of games) {
    if (g.color !== color) continue;
    const c = new Chess();
    for (const san of g.sans) {
      const k = positionKey(c.fen());
      let m = idx.get(k);
      if (!m) idx.set(k, (m = new Map()));
      const e = m.get(san) ?? { n: 0, pts: 0 };
      e.n++;
      e.pts += g.score;
      m.set(san, e);
      try {
        c.move(san);
      } catch {
        break;
      }
    }
  }
  return idx;
}

export function movesAt(idx: MoveIndex, fen: string): TreeMove[] {
  const m = idx.get(positionKey(fen));
  if (!m) return [];
  return [...m.entries()].map(([san, e]) => ({ san, ...e })).sort((a, b) => b.n - a.n);
}

/** Follow the most played move while at least `min` games agree. */
export function mainLine(idx: MoveIndex, from: string[] = [], maxPlies = 12, min = 2): string[] {
  const line = [...from];
  const c = new Chess();
  for (const s of line) c.move(s);
  while (line.length < from.length + maxPlies) {
    const top = movesAt(idx, c.fen())[0];
    if (!top || top.n < min) break;
    line.push(top.san);
    c.move(top.san);
  }
  return line;
}

/* ---------------- their openings ---------------- */

export interface OpeningFamily {
  name: string;
  n: number;
  pts: number;
  share: number;
  /** The usual first moves of it in their games. */
  line: string[];
}
export function families(games: Game[], color: Side): OpeningFamily[] {
  const mine = games.filter((g) => g.color === color);
  const map = new Map<string, { n: number; pts: number; lines: Map<string, number> }>();
  for (const g of mine) {
    const name = familyName(g.opening);
    if (!name || name === 'Unknown opening') continue;
    const e = map.get(name) ?? { n: 0, pts: 0, lines: new Map() };
    e.n++;
    e.pts += g.score;
    const l = g.sans.slice(0, 8).join(' ');
    e.lines.set(l, (e.lines.get(l) ?? 0) + 1);
    map.set(name, e);
  }
  return [...map.entries()]
    .map(([name, e]) => {
      // The shared start of its games: the longest prefix most of them follow.
      const top = [...e.lines.entries()].sort((a, b) => b[1] - a[1])[0][0].split(' ');
      let cut = top.length;
      for (let i = 1; i <= top.length; i++) {
        const pre = top.slice(0, i).join(' ');
        const n = [...e.lines.entries()].filter(([l]) => l === pre || l.startsWith(pre + ' ')).reduce((a, [, k]) => a + k, 0);
        if (n < e.n * 0.6) {
          cut = Math.max(2, i - 1);
          break;
        }
      }
      return { name, n: e.n, pts: e.pts, share: e.n / mine.length, line: top.slice(0, cut) };
    })
    .sort((a, b) => b.n - a.n);
}

/* ---------------- traps ---------------- */

export interface TrapHit {
  trap: Trap;
  /** Games that reached the moment of the trap. */
  chances: number;
  /** …and the mistake was played. */
  sprung: number;
}
export interface TrapReport {
  /** They were the victim and fell for it. */
  fellFor: TrapHit[];
  /** They were the victim, reached it, and avoided it. */
  dodged: TrapHit[];
  /** They were the trapper and steered into it. */
  sets: TrapHit[];
}

export function trapReport(games: Game[]): TrapReport {
  const victim = new Map<string, TrapHit>();
  const trapper = new Map<string, TrapHit>();
  for (const t of TRAPS) {
    const ts = t.moves.split(' ');
    const loser: Side = t.mistake % 2 === 0 ? 'w' : 'b';
    for (const g of games) {
      if (g.sans.length <= t.mistake) continue;
      let ok = true;
      for (let i = 0; i < t.mistake; i++)
        if (g.sans[i] !== ts[i]) {
          ok = false;
          break;
        }
      if (!ok) continue;
      const sprung = g.sans[t.mistake] === ts[t.mistake];
      const map = g.color === loser ? victim : trapper;
      const h = map.get(t.id) ?? { trap: t, chances: 0, sprung: 0 };
      h.chances++;
      if (sprung) h.sprung++;
      map.set(t.id, h);
    }
  }
  const v = [...victim.values()];
  return {
    fellFor: v.filter((h) => h.sprung > 0).sort((a, b) => b.sprung - a.sprung),
    dodged: v.filter((h) => h.sprung === 0 && h.chances >= 2).sort((a, b) => b.chances - a.chances),
    sets: [...trapper.values()].filter((h) => h.chances >= 2 || h.sprung > 0).sort((a, b) => b.chances - a.chances),
  };
}

/* ---------------- facts: form, timing, tilt, how games end ---------------- */

export type FactTone = 'good' | 'bad' | 'info';
export interface Fact {
  icon: string;
  /** good = good news for you (a weakness of theirs). */
  tone: FactTone;
  title: string;
  text?: string;
}

const avg = (gs: Game[]) => (gs.length ? gs.reduce((a, g) => a + g.score, 0) / gs.length : 0);

const PARTS = [
  { name: 'morning', test: (h: number) => h >= 5 && h < 12 },
  { name: 'afternoon', test: (h: number) => h >= 12 && h < 17 },
  { name: 'evening', test: (h: number) => h >= 17 && h < 22 },
  { name: 'night', test: (h: number) => h >= 22 || h < 5 },
];
const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

function bestWorst<T>(groups: { key: T; games: Game[] }[], min: number) {
  const ok = groups.filter((g) => g.games.length >= min).map((g) => ({ ...g, s: avg(g.games), w: g.games.filter((x) => x.score === 1).length / g.games.length }));
  if (ok.length < 2) return null;
  ok.sort((a, b) => b.s - a.s);
  const best = ok[0];
  const worst = ok[ok.length - 1];
  return best.s - worst.s >= 0.15 ? { best, worst } : null;
}

export interface Timing {
  /** When they usually play (your local time). */
  busiest?: string;
  best?: { when: string; s: number; n: number; w: number };
  worst?: { when: string; s: number; n: number; w: number };
  bestDay?: { when: string; s: number; n: number; w: number };
  worstDay?: { when: string; s: number; n: number; w: number };
}
export function timing(games: Game[]): Timing {
  const out: Timing = {};
  const dated = games.filter((g) => g.at > 0);
  if (dated.length < 12) return out;
  const parts = PARTS.map((p) => ({ key: p.name, games: dated.filter((g) => p.test(new Date(g.at).getHours())) }));
  const top = [...parts].sort((a, b) => b.games.length - a.games.length)[0];
  if (top.games.length / dated.length >= 0.4) out.busiest = top.key;
  const min = Math.max(6, Math.round(dated.length * 0.08));
  const bw = bestWorst(parts, min);
  if (bw) {
    out.best = { when: `in the ${bw.best.key}`.replace('in the night', 'late at night'), s: bw.best.s, n: bw.best.games.length, w: bw.best.w };
    out.worst = { when: `in the ${bw.worst.key}`.replace('in the night', 'late at night'), s: bw.worst.s, n: bw.worst.games.length, w: bw.worst.w };
  }
  const days = DAYS.map((d, i) => ({ key: d, games: dated.filter((g) => new Date(g.at).getDay() === i) }));
  const bd = bestWorst(days, min);
  if (bd) {
    out.bestDay = { when: `on ${bd.best.key}`, s: bd.best.s, n: bd.best.games.length, w: bd.best.w };
    out.worstDay = { when: `on ${bd.worst.key}`, s: bd.worst.s, n: bd.worst.games.length, w: bd.worst.w };
  }
  return out;
}

export function facts(games: Game[]): Fact[] {
  const out: Fact[] = [];
  if (games.length < 5) return out;
  const byTime = [...games].sort((a, b) => b.at - a.at);
  const all = avg(games);

  // Overall
  const wins = games.filter((g) => g.score === 1).length / games.length;
  const losses = games.filter((g) => g.score === 0).length / games.length;
  out.push({
    icon: 'trophy',
    tone: all >= 0.58 ? 'bad' : all <= 0.42 ? 'good' : 'info',
    title: `Wins ${portion(wins)} of their games`,
    text: `and loses ${portion(losses)}.`,
  });

  // Recent form
  const recent = byTime.slice(0, 10);
  if (games.length >= 20) {
    const r = avg(recent);
    const w = recent.filter((g) => g.score === 1).length;
    if (r >= all + 0.15) out.push({ icon: 'flame', tone: 'bad', title: 'On a hot streak', text: `Won ${w} of their last ${recent.length} games.` });
    else if (r <= all - 0.15) out.push({ icon: 'down', tone: 'good', title: 'Out of form lately', text: `Won only ${w} of their last ${recent.length} games.` });
  }

  // Tilt: the next game within an hour of a loss
  const asc = [...byTime].reverse();
  const after: Game[] = [];
  for (let i = 1; i < asc.length; i++) if (asc[i - 1].score === 0 && asc[i].at - asc[i - 1].at < 3600000) after.push(asc[i]);
  if (after.length >= 6) {
    const a = avg(after);
    if (a <= all - 0.12) out.push({ icon: 'alert', tone: 'good', title: 'Tilts after a loss', text: 'They lose more often in the game straight after a defeat.' });
    else if (a >= all + 0.1) out.push({ icon: 'retry', tone: 'bad', title: 'Bounces back after a loss', text: 'They play better straight after a defeat.' });
  }

  // How they lose and win
  const lost = games.filter((g) => g.score === 0 && g.end);
  const won = games.filter((g) => g.score === 1 && g.end);
  if (lost.length >= 5) {
    const time = lost.filter((g) => g.end === 'time').length / lost.length;
    const mate = lost.filter((g) => g.end === 'mate').length / lost.length;
    if (time >= 0.3) out.push({ icon: 'clock', tone: 'good', title: 'Often loses on time', text: `${cap(portion(time))} of their losses were on the clock – keep the pace up.` });
    if (mate >= 0.3) out.push({ icon: 'king', tone: 'good', title: 'Plays on until mate', text: `${cap(portion(mate))} of their losses end in checkmate – they rarely resign, so stay sharp to the end.` });
  }
  if (won.length >= 5) {
    const time = won.filter((g) => g.end === 'time').length / won.length;
    if (time >= 0.3) out.push({ icon: 'clock', tone: 'bad', title: 'Wins on the clock', text: 'Many of their wins come on time. Don’t fall behind on the clock.' });
  }
  const sized = games.filter((g) => g.plies && g.score === 0);
  if (sized.length >= 6) {
    const quick = sized.filter((g) => (g.plies ?? 99) <= 50).length / sized.length;
    if (quick >= 0.4) out.push({ icon: 'flame', tone: 'good', title: 'Collapses quickly', text: `${cap(portion(quick))} of their losses are over within 25 moves. Early pressure pays.` });
  }

  // Timing
  const tm = timing(games);
  if (tm.busiest) out.push({ icon: 'clock', tone: 'info', title: `Usually plays ${tm.busiest === 'night' ? 'late at night' : 'in the ' + tm.busiest}`, text: 'Your local time.' });
  if (tm.best && tm.worst) {
    out.push({ icon: 'up', tone: 'bad', title: `Best ${tm.best.when}`, text: `Wins ${portion(tm.best.w)} of those games.` });
    out.push({ icon: 'down', tone: 'good', title: `Weakest ${tm.worst.when}`, text: `Wins only ${portion(tm.worst.w)} of those games.` });
  }
  if (tm.bestDay && tm.worstDay) {
    out.push({ icon: 'up', tone: 'bad', title: `Best ${tm.bestDay.when}`, text: `Wins ${portion(tm.bestDay.w)} of those games.` });
    out.push({ icon: 'down', tone: 'good', title: `Weakest ${tm.worstDay.when}`, text: `Wins only ${portion(tm.worstDay.w)} of those games.` });
  }

  // Predictability
  for (const color of ['w', 'b'] as Side[]) {
    const gs = games.filter((g) => g.color === color);
    if (gs.length < 8) continue;
    const firstMine = color === 'w' ? (g: Game) => g.sans[0] : (g: Game) => `${g.sans[0]} ${g.sans[1]}`;
    const counts = new Map<string, number>();
    for (const g of gs) counts.set(firstMine(g), (counts.get(firstMine(g)) ?? 0) + 1);
    if (color === 'w') {
      const [mv, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
      if (n / gs.length >= 0.85) out.push({ icon: 'target', tone: 'good', title: `Predictable as White`, text: `Opens ${formatLine([mv], 0)} in ${portion(n / gs.length)} games.` });
      else if (counts.size >= 4 && n / gs.length < 0.5) out.push({ icon: 'spark', tone: 'info', title: 'Mixes up their first move as White' });
    }
  }
  return out;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/* ---------------- the game plan ---------------- */

export interface PlanStep {
  icon: string;
  tone: FactTone;
  title: string;
  text: string;
  line?: string[];
  href?: string;
}

/**
 * A few concrete steps for a game where you have `me`.
 * They have the other colour; their games with that colour are what counts.
 */
export function gamePlan(games: Game[], me: Side, traps: TrapReport, idx: MoveIndex): PlanStep[] {
  const them = otherSide(me);
  const gs = games.filter((g) => g.color === them);
  const steps: PlanStep[] = [];
  if (gs.length < 3) return steps;
  const overall = avg(gs);
  const start = movesAt(idx, START_FEN);
  const total = start.reduce((a, m) => a + m.n, 0);

  if (me === 'w') {
    // Which first move of yours do they handle worst?
    const tried = start.filter((m) => m.n >= 4);
    const worst = [...tried].sort((a, b) => a.pts / a.n - b.pts / b.n)[0];
    if (worst && worst.pts / worst.n <= overall - 0.08 && tried.length > 1) {
      const reply = movesAt(idx, new Chess().move(worst.san).after)[0];
      steps.push({
        icon: 'target',
        tone: 'good',
        title: `Open with ${formatLine([worst.san], 0)}`,
        text: `They score worst against it${reply ? ` and usually answer ${formatLine([reply.san], 1)}` : ''}.`,
        line: mainLine(idx, [worst.san], 10),
      });
    } else if (start[0]) {
      const line = mainLine(idx, [start[0].san], 10);
      steps.push({
        icon: 'compass',
        tone: 'info',
        title: `Expect ${formatLine(line.slice(0, 2), 0)}`,
        text: `Most of their games as Black start with ${formatLine([start[0].san], 0)}; this is how they usually answer it.`,
        line,
      });
    }
    // A first move they've hardly faced
    const faced = new Set(start.filter((m) => m.n / total >= 0.04).map((m) => m.san));
    const fresh = ['e4', 'd4', 'c4', 'Nf3'].find((m) => !faced.has(m));
    if (fresh && total >= 15)
      steps.push({ icon: 'spark', tone: 'good', title: `Surprise them with ${formatLine([fresh], 0)}`, text: 'They have hardly ever faced it, so they will be on their own from move one.' });
  } else {
    const top = start[0];
    if (top) {
      const share = top.n / total;
      const line = mainLine(idx, [top.san], 10);
      steps.push({
        icon: 'compass',
        tone: 'info',
        title: `Expect ${formatLine([top.san], 0)}`,
        text: `${oftenWord(share)} their first move. Their usual line: ${formatLine(line.slice(0, 8), 0)}.`,
        line,
      });
      // Which of your replies troubles them most?
      const replies = movesAt(idx, new Chess().move(top.san).after).filter((m) => m.n >= 4);
      const worst = [...replies].sort((a, b) => a.pts / a.n - b.pts / b.n)[0];
      if (worst && replies.length > 1 && worst.pts / worst.n <= overall - 0.08)
        steps.push({
          icon: 'target',
          tone: 'good',
          title: `Answer with ${formatLine([worst.san], 1)}`,
          text: `Against ${formatLine([top.san], 0)} they score worst when the reply is ${worst.san}.`,
          line: mainLine(idx, [top.san, worst.san], 8),
        });
    }
  }

  // Openings to steer towards and away from
  const fam = families(games, them).filter((f) => f.n >= 4);
  const weak = [...fam].sort((a, b) => a.pts / a.n - b.pts / b.n)[0];
  const strong = [...fam].sort((a, b) => b.pts / b.n - a.pts / a.n)[0];
  if (weak && weak.pts / weak.n <= Math.min(0.45, overall - 0.08))
    steps.push({ icon: 'flame', tone: 'good', title: `Steer into the ${weak.name}`, text: 'They struggle there – it is their weakest opening.', line: weak.line });
  if (strong && strong !== weak && strong.pts / strong.n >= Math.max(0.6, overall + 0.08))
    steps.push({ icon: 'alert', tone: 'bad', title: `Be ready for the ${strong.name}`, text: 'Their best opening – know your moves there or sidestep it.', line: strong.line });

  // A trap they have fallen for with this colour
  const t = traps.fellFor.find((h) => h.trap.trapper === me);
  if (t)
    steps.push({
      icon: 'bulb',
      tone: 'good',
      title: `Set the ${t.trap.name}`,
      text: t.sprung > 1 ? `They have fallen for it ${t.sprung} times.` : 'They have fallen for it before.',
      href: `#/traps/${t.trap.id}`,
    });
  return steps.slice(0, 5);
}

/* ---------------- new lately ---------------- */

export function newLately(games: Game[]): { name: string; color: Side; n: number }[] {
  if (games.length < 30) return [];
  const byTime = [...games].sort((a, b) => b.at - a.at);
  const k = Math.max(15, Math.round(games.length * 0.2));
  const recent = byTime.slice(0, k);
  const older = byTime.slice(k);
  const out: { name: string; color: Side; n: number }[] = [];
  for (const color of ['w', 'b'] as Side[]) {
    const fr = families(recent, color);
    const old = older.filter((g) => g.color === color);
    for (const f of fr) {
      if (f.n < 2) continue;
      const before = old.filter((g) => familyName(g.opening) === f.name).length;
      if (before / Math.max(1, old.length) < 0.03) out.push({ name: f.name, color, n: f.n });
    }
  }
  return out.slice(0, 4);
}

/* ---------------- your repertoire against theirs ---------------- */

export interface PrepGap {
  line: string[];
  /** Their move your repertoire has no answer to. */
  san: string;
  n: number;
  share: number;
  repId: string;
  repName: string;
}
export interface PrepHit {
  line: string[];
  san: string;
  n: number;
}
export interface PrepReport {
  reps: number;
  gaps: PrepGap[];
  ready: PrepHit[];
  /** How much of what they play your prep covers, 0..1 (weighted by games). */
  cover: number;
}

/** Walk your repertoires for `me` and look up what they play at each of their turns. */
export function prepCheck(reps: Repertoire[], me: Side, idx: MoveIndex): PrepReport {
  const mine = reps.filter((r) => r.side === me && r.root.children.length);
  const gaps: PrepGap[] = [];
  const ready: PrepHit[] = [];
  let hit = 0;
  let miss = 0;
  const seen = new Set<string>();
  const walk = (nodes: { rep: Repertoire; node: RepNode }[], line: string[], fen: string) => {
    const key = positionKey(fen);
    if (seen.has(key) || line.length > 24) return;
    seen.add(key);
    const turn: Side = line.length % 2 === 0 ? 'w' : 'b';
    const kids = nodes.flatMap((x) => x.node.children.map((c) => ({ rep: x.rep, node: c })));
    const next = (san: string) => {
      const c = new Chess(fen);
      c.move(san);
      walk(
        kids.filter((k) => k.node.san === san),
        [...line, san],
        c.fen(),
      );
    };
    if (turn === me) {
      for (const san of new Set(kids.map((k) => k.node.san))) next(san);
      return;
    }
    const theirs = movesAt(idx, fen);
    const total = theirs.reduce((a, m) => a + m.n, 0);
    if (!total) return;
    const prepared = kids.length > 0 || line.length < 8;
    for (const m of theirs) {
      if (m.n < 2) continue;
      if (kids.some((k) => k.node.san === m.san)) {
        hit += m.n;
        if (m.n / total >= 0.3) ready.push({ line, san: m.san, n: m.n });
        next(m.san);
      } else if (prepared) {
        miss += m.n;
        const rep = (kids[0] ?? nodes[0]).rep;
        gaps.push({ line, san: m.san, n: m.n, share: m.n / total, repId: rep.id, repName: rep.name });
      }
    }
  };
  if (mine.length)
    walk(
      mine.map((rep) => ({ rep, node: rep.root })),
      [],
      START_FEN,
    );
  return {
    reps: mine.length,
    gaps: gaps.sort((a, b) => b.n - a.n).slice(0, 6),
    ready: ready.sort((a, b) => a.line.length - b.line.length || b.n - a.n).slice(0, 4),
    cover: hit + miss ? hit / (hit + miss) : 0,
  };
}

/* ---------------- recent scouts ---------------- */

export interface ScoutTarget {
  site: Site;
  user: string;
  t: number;
}
const RECENT_KEY = 'ot.scout.recent';
export function recentScouts(): ScoutTarget[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}
export function rememberScout(site: Site, user: string) {
  const list = recentScouts().filter((s) => !(s.site === site && s.user.toLowerCase() === user.toLowerCase()));
  list.unshift({ site, user, t: Date.now() });
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    /* ignore */
  }
}
export function forgetScout(site: Site, user: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recentScouts().filter((s) => !(s.site === site && s.user === user))));
  } catch {
    /* ignore */
  }
}

/** How many games a scout reads. */
export const SCOUT_GAMES = 200;

