import { Chess, type Move, type Square } from 'chess.js';
import type { Side } from './chess';
import { OPENINGS } from '../data/openings';
import { LESSONS } from '../data/lessons';
import { TRAPS, trapsFor, type Trap } from '../data/traps';
import { analyse, type BotLine } from './botEngine';
import { fetchExplorer, MASTERS_SRC, type ExplorerResult, type ExplorerSource } from './explorer';

/* ------------------------------------------------------------------ */
/* Bots                                                                */
/* ------------------------------------------------------------------ */

export interface Bot {
  id: string;
  name: string;
  tag: string;
  blurb: string;
  /** Search depth and how many candidate moves it weighs. */
  depth: number;
  multipv: number;
  /** Softmax temperature in centipawns: higher = picks weaker moves more often. 0 = always the best. */
  temp: number;
  /** Chance of walking into a known trap when the game reaches it through common moves. */
  trapFall: number;
  /** Lichess rating buckets whose games it copies in the opening (when Lichess is connected). */
  ratings: number[];
  /** Think time range in ms (shortened by the clock). */
  think: [number, number];
  colour: string;
}

export const BOTS: Bot[] = [
  {
    id: 'sprout',
    name: 'Sprout',
    tag: 'Beginner',
    blurb: 'Knows the rules and loves grabbing material. Falls for traps a lot.',
    depth: 5,
    multipv: 8,
    temp: 150,
    trapFall: 0.8,
    ratings: [400, 1000],
    think: [500, 1400],
    colour: '#5fae5a',
  },
  {
    id: 'scout',
    name: 'Scout',
    tag: 'Casual',
    blurb: 'Plays sensible chess but misses a tactic now and then.',
    depth: 7,
    multipv: 6,
    temp: 70,
    trapFall: 0.5,
    ratings: [1200, 1400],
    think: [600, 1800],
    colour: '#3d8fd1',
  },
  {
    id: 'ranger',
    name: 'Ranger',
    tag: 'Club player',
    blurb: 'Solid and alert. Loose pieces get punished.',
    depth: 10,
    multipv: 4,
    temp: 30,
    trapFall: 0.25,
    ratings: [1600, 1800],
    think: [700, 2200],
    colour: '#8a63d2',
  },
  {
    id: 'warden',
    name: 'Warden',
    tag: 'Strong',
    blurb: 'Rarely blunders. A real test of your preparation.',
    depth: 14,
    multipv: 3,
    temp: 10,
    trapFall: 0.08,
    ratings: [2000, 2200],
    think: [800, 2600],
    colour: '#d98a2b',
  },
  {
    id: 'titan',
    name: 'Titan',
    tag: 'Full strength',
    blurb: 'Stockfish at full power for this device. No mercy.',
    depth: 18,
    multipv: 1,
    temp: 0,
    trapFall: 0,
    ratings: [2200, 2500],
    think: [800, 2600],
    colour: '#c2412d',
  },
];
export const botById = (id: string) => BOTS.find((b) => b.id === id) ?? BOTS[1];

const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const capDepth = (d: number) => (TOUCH ? Math.min(d, 14) : d);
export const COACH_DEPTH = TOUCH ? 11 : 13;

/* ------------------------------------------------------------------ */
/* The opening book: the library's variations and lesson chapters      */
/* ------------------------------------------------------------------ */

export interface BookLine {
  id: string;
  name: string;
  sans: string[];
}
export interface Book {
  openingId: string;
  name: string;
  side: Side;
  base: string[];
  lines: BookLine[];
  /** Lesson notes: `${ply}|${prefix}|${san}` → explanation of that move. */
  notes: Map<string, string>;
}

const bookCache = new Map<string, Book>();
export function getBook(openingId: string): Book | null {
  if (bookCache.has(openingId)) return bookCache.get(openingId)!;
  const o = OPENINGS.find((x) => x.id === openingId);
  if (!o) return null;
  const lines: BookLine[] = [{ id: 'main', name: o.name, sans: o.moves.split(' ') }];
  for (const v of o.variations) lines.push({ id: v.id, name: v.name, sans: v.moves.split(' ') });
  const notes = new Map<string, string>();
  const lesson = LESSONS.find((l) => l.openingId === openingId);
  for (const ch of lesson?.chapters ?? []) {
    const sans = ch.steps.map((s) => s.san);
    if (!lines.some((l) => l.sans.join(' ') === sans.join(' '))) lines.push({ id: `ch:${ch.id}`, name: ch.title, sans });
    ch.steps.forEach((s, i) => s.text && notes.set(noteKey(sans.slice(0, i), s.san), s.text));
  }
  const b: Book = { openingId, name: o.name, side: o.side, base: o.moves.split(' '), lines, notes };
  bookCache.set(openingId, b);
  return b;
}
const noteKey = (prefix: string[], san: string) => `${prefix.join(' ')}|${san}`;
export const bookNote = (book: Book, prefix: string[], san: string) => book.notes.get(noteKey(prefix, san));

const startsWith = (line: string[], prefix: string[]) => prefix.length <= line.length && prefix.every((s, i) => line[i] === s);

/** Book moves from this position, with the lines that continue with each. */
export function bookMoves(book: Book, sans: string[]): Map<string, BookLine[]> {
  const out = new Map<string, BookLine[]>();
  for (const l of book.lines) {
    if (l.sans.length <= sans.length || !startsWith(l.sans, sans)) continue;
    const m = l.sans[sans.length];
    out.set(m, [...(out.get(m) ?? []), l]);
  }
  return out;
}

/** The deepest book line the game is still following (for naming the variation). */
export function currentLine(book: Book, sans: string[]): BookLine | null {
  const depth = (l: BookLine) => {
    let n = 0;
    while (n < sans.length && n < l.sans.length && l.sans[n] === sans[n]) n++;
    return n;
  };
  const scored = book.lines.map((l) => ({ l, n: depth(l) }));
  const max = Math.max(0, ...scored.map((x) => x.n));
  if (max <= book.base.length) return null;
  const top = scored.filter((x) => x.n === max);
  // Name a variation only once the game has picked one: a single candidate, or one played to its end.
  const done = top.find((x) => x.n === x.l.sans.length);
  if (done) return done.l;
  return top.length === 1 ? top[0].l : null;
}

/* How often each line has come up, so "every variation" mode cycles through them all. */
const SEEN_KEY = 'ot.play.seen';
function readSeen(): Record<string, Record<string, number>> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}');
  } catch {
    return {};
  }
}
export function markLinesSeen(book: Book, sans: string[]) {
  const seen = readSeen();
  const mine = (seen[book.openingId] ??= {});
  // A line counts as practised when the game followed it to its end (or as far as the game went).
  for (const l of book.lines) {
    const n = Math.min(l.sans.length, sans.length);
    if (n > book.base.length && startsWith(sans, l.sans.slice(0, n)) && (n === l.sans.length || n === sans.length)) mine[l.id] = (mine[l.id] ?? 0) + 1;
  }
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    /* ignore */
  }
}
export function seenCount(book: Book): { practised: number; total: number } {
  const mine = readSeen()[book.openingId] ?? {};
  return { practised: book.lines.filter((l) => (mine[l.id] ?? 0) > 0).length, total: book.lines.length };
}

/* ------------------------------------------------------------------ */
/* Choosing the bot's move                                             */
/* ------------------------------------------------------------------ */

export type Replies = 'common' | 'all' | 'line';

export interface BotContext {
  bot: Bot;
  botSide: Side;
  sans: string[];
  book: Book | null;
  replies: Replies;
  /** For 'line': the variation to steer into. */
  lineId?: string;
  /** Explorer database for "most common moves". */
  src: ExplorerSource;
  /** Traps the bot has already decided about this game (so it rolls the dice once per trap). */
  trapRolls: Map<string, boolean>;
  /** Opponent Scout sparring: the scouted player's own moves here, if they have played this position. */
  personal?: (sans: string[]) => { san: string; n: number }[];
}

export interface BotChoice {
  san: string;
  why: 'opening' | 'line' | 'book' | 'explorer' | 'trap' | 'punish' | 'engine' | 'scout';
  /** Share of games for explorer moves. */
  share?: number;
  trap?: Trap;
}

const pick = <T,>(items: T[], weight: (t: T) => number): T => {
  const ws = items.map((t) => Math.max(0, weight(t)));
  const sum = ws.reduce((a, b) => a + b, 0);
  if (sum <= 0) return items[0];
  let r = Math.random() * sum;
  for (let i = 0; i < items.length; i++) if ((r -= ws[i]) <= 0) return items[i];
  return items[items.length - 1];
};

/** Explorer source for the bot: Lichess games at its level when connected, otherwise master games. */
export function botSource(bot: Bot, connected: boolean): ExplorerSource {
  return connected ? { db: 'lichess', ratings: bot.ratings, speeds: ['blitz', 'rapid', 'classical'] } : MASTERS_SRC;
}

async function explorerAt(sans: string[], src: ExplorerSource): Promise<ExplorerResult | null> {
  try {
    const c = new Chess();
    for (const s of sans) c.move(s);
    return await fetchExplorer(c.fen(), src);
  } catch {
    return null;
  }
}

const traps = (book: Book | null) => (book ? trapsFor(book.openingId) : TRAPS);

export async function chooseBotMove(ctx: BotContext): Promise<BotChoice> {
  const { sans, book, bot, botSide } = ctx;
  const c = new Chess();
  for (const s of sans) c.move(s);
  const legal = new Set(c.moves());
  const ok = (san?: string) => !!san && legal.has(san);

  // 1. Reach the chosen opening: play its defining moves.
  if (book && startsWith(book.base, sans) && sans.length < book.base.length && ok(book.base[sans.length]))
    return { san: book.base[sans.length], why: 'opening' };

  // 1b. Sparring with a scouted player: play what they play, as often as they play it.
  if (ctx.personal) {
    const opts = ctx.personal(sans).filter((m) => ok(m.san));
    const total = opts.reduce((a, m) => a + m.n, 0);
    if (opts.length && total >= 1) {
      const m = pick(opts, (x) => x.n);
      return { san: m.san, why: 'scout', share: m.n / total };
    }
  }

  // 2. A trap the user just fell into: the bot plays the punishment from the trap line.
  for (const t of traps(book)) {
    if (t.trapper !== botSide) continue;
    const ts = t.moves.split(' ');
    if (sans.length > t.mistake && sans.length < ts.length && startsWith(ts, sans) && ok(ts[sans.length])) return { san: ts[sans.length], why: 'punish', trap: t };
  }

  // 3. A chosen variation: follow it while the game does.
  if (ctx.replies === 'line' && book && ctx.lineId) {
    const l = book.lines.find((x) => x.id === ctx.lineId);
    if (l && startsWith(l.sans, sans) && sans.length < l.sans.length && ok(l.sans[sans.length])) return { san: l.sans[sans.length], why: 'line' };
  }

  // Explorer stats for this position (used for traps and "most common moves").
  const ex = sans.length < 30 ? await explorerAt(sans, ctx.src) : null;
  const exTotal = ex ? ex.moves.reduce((a, m) => a + m.total, 0) : 0;
  const shareOf = (san: string) => (ex && exTotal ? (ex.moves.find((m) => m.san === san)?.total ?? 0) / exTotal : null);

  // 4. Walk into a trap – but only along moves people really play.
  if (bot.trapFall > 0) {
    for (const t of traps(book)) {
      if (t.trapper === botSide) continue;
      const ts = t.moves.split(' ');
      if (sans.length > t.mistake || !startsWith(ts, sans) || !ok(ts[sans.length])) continue;
      const next = ts[sans.length];
      if (sans.length === t.mistake) {
        if (!ctx.trapRolls.has(t.id)) ctx.trapRolls.set(t.id, Math.random() < bot.trapFall);
        if (ctx.trapRolls.get(t.id)) return { san: next, why: 'trap', trap: t, share: shareOf(next) ?? undefined };
        continue;
      }
      // Steer towards the trap only with a move that is common here.
      const sh = shareOf(next);
      if (sh !== null && sh >= 0.08 && Math.random() < bot.trapFall) return { san: next, why: 'explorer', share: sh };
    }
  }

  // 5. The opening book.
  if (ctx.replies === 'all' && book) {
    const cands = bookMoves(book, sans);
    const opts = [...cands.entries()].filter(([s]) => ok(s));
    if (opts.length) {
      const seen = readSeen()[book.openingId] ?? {};
      const [san] = pick(opts, ([, ls]) => ls.reduce((a, l) => a + 1 / (1 + (seen[l.id] ?? 0)) ** 2, 0));
      return { san, why: 'book' };
    }
  }
  if (ex && exTotal >= 20) {
    const opts = ex.moves.filter((m) => m.total / exTotal >= 0.03 && ok(m.san));
    if (opts.length) {
      const m = pick(opts, (x) => x.total);
      return { san: m.san, why: 'explorer', share: m.total / exTotal };
    }
  }
  // Out of the explorer but still in the library: stay in the studied lines.
  if (book) {
    const opts = [...bookMoves(book, sans).keys()].filter(ok);
    if (opts.length) return { san: opts[Math.floor(Math.random() * opts.length)], why: 'book' };
  }

  // 6. The engine, weakened by level.
  const lines = await analyse(c.fen(), { depth: capDepth(bot.depth), multipv: bot.multipv });
  if (!lines.length) return { san: [...legal][0], why: 'engine' };
  if (bot.temp <= 0 || lines.length === 1) return { san: lines[0].san, why: 'engine' };
  const best = lines[0].score;
  const l = pick(lines, (x) => Math.exp((Math.max(-2000, x.score) - best) / bot.temp));
  return { san: l.san, why: 'engine' };
}

/* ------------------------------------------------------------------ */
/* The coach: was the player's move a mistake, and why?                */
/* ------------------------------------------------------------------ */

export type NoteKind = 'blunder' | 'mistake' | 'inaccuracy' | 'book' | 'trap';
export interface CoachNote {
  ply: number;
  kind: NoteKind;
  title: string;
  text: string;
  /** Better move (SAN) and its line. */
  better?: string;
  betterLine?: string[];
  /** The opponent's best answer to the played move. */
  refutation?: string[];
  /** Engine scores from the player's view, before and after (centipawns). */
  before?: number;
  after?: number;
  /** Lesson note on the book move, when there is one. */
  bookText?: string;
}

const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const sideWord = (s: Side) => (s === 'w' ? 'White' : 'Black');
const winChance = (cp: number) => 1 / (1 + Math.exp(-0.004 * Math.max(-3000, Math.min(3000, cp))));

function material(c: Chess, side: Side): number {
  let n = 0;
  for (const row of c.board()) for (const p of row) if (p) n += (p.color === side ? 1 : -1) * VAL[p.type];
  return n;
}

function lostPhrase(d: number): string {
  if (d <= -8) return 'your queen';
  if (d <= -4.5) return 'a rook';
  if (d <= -2.5) return 'a piece';
  if (d <= -1.5) return 'two pawns';
  return 'a pawn';
}

/** Material change for `side` over the first plies of a line (ending after an even number of half-moves where possible). */
function materialSwing(fen: string, line: string[], side: Side, plies = 6): number {
  const c = new Chess(fen);
  const start = material(c, side);
  let end = start;
  const n = Math.min(line.length, plies);
  for (let i = 0; i < n; i++) {
    try {
      c.move(line[i]);
    } catch {
      break;
    }
    // Only count the balance after our reply (or at the end), so a trade in progress isn't a "loss".
    if (c.turn() !== side || i === n - 1) end = material(c, side);
  }
  return end - start;
}

/** Short description of what a good move does. */
function describeMove(fen: string, san: string): string {
  const c = new Chess(fen);
  let m: Move;
  try {
    m = c.move(san);
  } catch {
    return '';
  }
  if (m.isKingsideCastle() || m.isQueensideCastle()) return 'gets your king to safety';
  if (c.isCheckmate()) return 'is checkmate';
  if (m.captured) return `takes the ${NAME[m.captured]} on ${m.to}`;
  if (m.san.includes('+')) return 'gives check and keeps the initiative';
  const backRank = m.color === 'w' ? '1' : '8';
  if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === backRank) return 'develops a piece';
  if (m.piece === 'p' && 'cdef'.includes(m.to[0]) && ['4', '5'].includes(m.to[1])) return 'claims the centre';
  return '';
}

function forkText(c: Chess, reply: Move, victim: Side): string | null {
  const targets: string[] = [];
  for (const row of c.board())
    for (const p of row) {
      if (!p || p.color !== victim || (VAL[p.type] < 3 && p.type !== 'k')) continue;
      if (c.attackers(p.square as Square, reply.color).includes(reply.to)) targets.push(p.type === 'k' ? 'king' : `${NAME[p.type]} on ${p.square}`);
    }
  return targets.length >= 2 ? `${reply.san} attacks your ${targets.slice(0, 2).join(' and ')} at the same time – a fork.` : null;
}

/** Plain-English reason for a bad move, from the engine's refutation. */
function explain(fenBefore: string, played: Move, after: BotLine | undefined, me: Side, ply: number): string {
  const opp = sideWord(me === 'w' ? 'b' : 'w');
  if (!after) return '';
  if (after.mate !== undefined && after.mate > 0) {
    return after.mate === 1 ? `It allows mate in one: ${after.pv[0]}.` : `It allows a forced mate: ${after.pv.slice(0, Math.min(after.pv.length, after.mate * 2 - 1)).join(' ')}.`;
  }
  const fenAfter = new Chess(fenBefore);
  fenAfter.move(played.san);
  const swing = materialSwing(fenBefore, [played.san, ...after.pv], me, 7);
  const c = new Chess(fenAfter.fen());
  let reply: Move | null = null;
  try {
    reply = c.move(after.pv[0]);
  } catch {
    /* ignore */
  }
  if (reply && swing <= -0.5) {
    const fork = forkText(c, reply, me);
    if (fork) return `${fork} You end up losing ${lostPhrase(swing)}.`;
    if (reply.captured) {
      const where = reply.to === played.to ? `your ${NAME[played.piece]} on ${reply.to} can simply be taken` : `it leaves your ${NAME[reply.captured]} on ${reply.to} without enough protection`;
      return `The problem: ${where} – ${opp} plays ${reply.san}. You lose ${lostPhrase(swing)}.`;
    }
    return `After ${opp}’s best answer, ${after.pv.slice(0, 4).join(' ')}, you lose ${lostPhrase(swing)}.`;
  }
  // No material loss: positional or opening-principle reasons.
  const startRank = me === 'w' ? '1' : '8';
  const homeMinors = new Chess(fenBefore)
    .board()
    .flat()
    .filter((p) => p && p.color === me && (p.type === 'n' || p.type === 'b') && p.square[1] === startRank).length;
  if (ply < 16) {
    if (played.piece === 'q' && homeMinors >= 2) return `Bringing the queen out this early lets ${opp} develop while attacking it, gaining time.`;
    if (played.piece === 'k' && !played.isKingsideCastle() && !played.isQueensideCastle()) return 'Your king gives up the right to castle and stays in the centre.';
    if (played.piece === 'p' && 'abgh'.includes(played.to[0]) && homeMinors >= 2) return 'A pawn move on the edge does little for development or the centre, and your pieces are still at home.';
    if (played.piece !== 'p' && homeMinors >= 2 && played.from[1] !== startRank) return 'This moves the same piece again while other pieces are still undeveloped – you lose time.';
  }
  return '';
}

/**
 * Review the player's move. `pre` is the engine's view of the position before the move (with
 * the best moves), usually worked out while the player was thinking.
 */
export async function reviewMove(opts: {
  fenBefore: string;
  san: string;
  ply: number;
  me: Side;
  sansBefore: string[];
  book: Book | null;
  pre?: BotLine[];
}): Promise<CoachNote | null> {
  const { fenBefore, san, ply, me, sansBefore, book } = opts;
  const c = new Chess(fenBefore);
  const played = c.move(san);
  const fenAfter = c.fen();

  // Did the player fall into a known trap?
  for (const t of traps(book)) {
    if (t.trapper === me) continue;
    const ts = t.moves.split(' ');
    if (ply === t.mistake && startsWith(ts, [...sansBefore, san])) {
      return {
        ply,
        kind: 'trap',
        title: `You fell for the ${t.name}`,
        text: `${san} is the classic mistake here. ${t.avoid}`,
        better: undefined,
      };
    }
  }

  const pre = opts.pre?.length ? opts.pre : await analyse(fenBefore, { depth: COACH_DEPTH, multipv: 3 });
  let after: BotLine | undefined;
  let afterScore: number;
  if (c.isCheckmate()) afterScore = 10000;
  else if (c.isDraw()) afterScore = 0;
  else {
    after = (await analyse(fenAfter, { depth: COACH_DEPTH, multipv: 1 }))[0];
    afterScore = after ? -after.score : 0;
  }
  const best = pre[0];
  const bestScore = best ? best.score : afterScore;
  const playedIsBest = best?.san === san;
  const loss = playedIsBest ? 0 : winChance(bestScore) - winChance(afterScore);

  // Book check: was this position in the studied lines, and did the player leave them?
  let bookMsg: { text: string; move: string; note?: string } | null = null;
  if (book) {
    const moves = bookMoves(book, sansBefore);
    if (moves.size && !moves.has(san)) {
      const [move, ls] = [...moves.entries()].sort((a, b) => b[1].length - a[1].length)[0];
      bookMsg = { move, text: `In the library line “${ls[0].name}”, the usual move here is ${move}.`, note: bookNote(book, sansBefore, move) };
    }
  }

  const kind: NoteKind | null = loss >= 0.2 ? 'blunder' : loss >= 0.1 ? 'mistake' : loss >= 0.05 ? 'inaccuracy' : bookMsg ? 'book' : null;
  if (!kind) return null;

  const better = bookMsg && (kind === 'book' || kind === 'inaccuracy') ? bookMsg.move : best?.san;
  const betterLine = better === best?.san ? best?.pv : [better!];
  const desc = better ? describeMove(fenBefore, better) : '';
  const title =
    kind === 'blunder' ? `${san} is a blunder` : kind === 'mistake' ? `${san} is a mistake` : kind === 'inaccuracy' ? `${san} is a little inaccurate` : `${san} leaves the book`;
  let text = '';
  if (kind === 'book') {
    text = `${bookMsg!.text} Your move is playable – the engine rates it about the same – but it isn’t the line you’re studying.`;
  } else {
    text = explain(fenBefore, played, after, me, ply);
    const opp = sideWord(me === 'w' ? 'b' : 'w');
    if (!text)
      text =
        kind === 'inaccuracy'
          ? `Not a big error, but there was something better, and ${opp} gets an easier game.`
          : `It hands ${opp} the better game. ${opp}’s best answer is ${after?.pv.slice(0, 3).join(' ') ?? ''}.`;
    if (bookMsg) text += ` ${bookMsg.text}`;
  }
  if (better && kind !== 'book') text += ` Better was ${better}${desc ? ` – it ${desc}` : ''}.`;
  return {
    ply,
    kind,
    title,
    text: text.trim(),
    better,
    betterLine,
    refutation: after?.pv,
    before: bestScore,
    after: afterScore,
    bookText: bookMsg?.note,
  };
}

/** "+0.4" from a centipawn score; mates as "mate". */
export function scoreText(cp?: number): string {
  if (cp === undefined) return '';
  if (Math.abs(cp) >= 9000) return cp > 0 ? 'winning (mate)' : 'losing (mate)';
  const v = cp / 100;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;
}
