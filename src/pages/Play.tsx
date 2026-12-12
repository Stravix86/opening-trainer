import { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusMode } from '../lib/focus';
import { BoardTop, MoveStrip } from '../components/BoardTop';
import { SessionBar } from '../components/SessionBar';
import { clearResume, endActivity, noteActivity, readResume, writeResume } from '../lib/resume';
import { Chess } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { Board } from '../components/Board';
import { MoveList } from '../components/MoveList';
import { Button, Icon, LinkButton } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sanSquares, sideName, tryMove, type Side } from '../lib/chess';
import { OPENINGS } from '../data/openings';
import { useRoute } from '../lib/router';
import { useExplorerSource, sourceLabel } from '../lib/explorer';
import { playSound } from '../lib/sound';
import { analyse, shutdownBot, type BotLine } from '../lib/botEngine';
import {
  BOTS,
  COACH_DEPTH,
  botById,
  botSource,
  chooseBotMove,
  currentLine,
  getBook,
  markLinesSeen,
  reviewMove,
  scoreText,
  seenCount,
  type Bot,
  type BotChoice,
  type CoachNote,
  type Replies,
} from '../lib/bot';
import type { Trap } from '../data/traps';
import { cachedGames, loadGames, type Game as PlayedGame, type Site } from '../lib/games';
import { movesAt, moveIndex, SCOUT_GAMES } from '../lib/scout';

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

interface Setup {
  openingId: string; // '' = any opening
  side: Side;
  botId: string;
  replies: Replies;
  lineId: string;
  time: string; // '' = untimed, else "min+inc"
  coach: boolean;
  /** Opponent Scout sparring: the bot plays this player's own opening moves. */
  scout?: { site: Site; user: string };
}
const SETUP_KEY = 'ot.play.setup';
const TIMES = ['', '3+2', '5+3', '10+0', '15+10', '30+0'];
const timeLabel = (t: string) => (t ? t.replace('+', ' + ') : 'Untimed');

function readSetup(): Setup {
  const d: Setup = { openingId: '', side: 'w', botId: 'scout', replies: 'common', lineId: '', time: '', coach: true };
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(SETUP_KEY) || '{}') };
  } catch {
    return d;
  }
}

interface Played {
  t: number;
  o: string;
  bot: string;
  side: Side;
  result: 'win' | 'loss' | 'draw';
  /** The moves, space-separated (games saved before this have none). */
  m?: string;
}
const HIST_KEY = 'ot.play.history';
function readHistory(): Played[] {
  try {
    return JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
  } catch {
    return [];
  }
}
function saveResult(p: Played) {
  try {
    localStorage.setItem(HIST_KEY, JSON.stringify([p, ...readHistory()].slice(0, 200)));
  } catch {
    /* ignore */
  }
}

interface SavedGame {
  setup: Setup;
  sans: string[];
  notes: CoachNote[];
  clock: { w: number; b: number; inc: number } | null;
}
const GAME_KEY = 'play';

export function PlayPage() {
  const route = useRoute();
  // An unfinished game comes back as you left it – unless you came here to start something specific.
  const [saved, setSaved] = useState(() => readResume<SavedGame>(GAME_KEY, 7 * 86400000));
  const autoResume = useRef(!!saved && !route.query.get('o') && !route.query.get('scout'));
  const [setup, setSetup] = useState<Setup>(() => {
    if (autoResume.current && saved) return saved.setup;
    const s = readSetup();
    const o = route.query.get('o');
    const op = o ? OPENINGS.find((x) => x.id === o) : undefined;
    if (op) {
      s.openingId = op.id;
      s.side = op.side;
      s.lineId = route.query.get('line') ?? '';
      s.replies = s.lineId ? 'line' : s.replies === 'line' ? 'common' : s.replies;
    }
    const side = route.query.get('side');
    if (side === 'w' || side === 'b') s.side = side;
    const sc = route.query.get('scout');
    if (sc) {
      const [site, ...u] = sc.split(':');
      if ((site === 'lichess' || site === 'chesscom') && u.length) {
        s.scout = { site, user: u.join(':') };
        s.openingId = '';
        s.lineId = '';
        if (s.replies === 'line') s.replies = 'common';
      }
    } else if (o) s.scout = undefined;
    return s;
  });
  const [game, setGame] = useState(autoResume.current ? 1 : 0);
  const [resumeWith, setResumeWith] = useState<SavedGame | null>(autoResume.current ? saved : null);
  const discard = () => {
    clearResume(GAME_KEY);
    endActivity('play');
    setSaved(null);
    setResumeWith(null);
  };
  useEffect(() => {
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
    } catch {
      /* ignore */
    }
  }, [setup]);
  useEffect(() => () => shutdownBot(), []);

  if (!game)
    return (
      <>
        {saved && (
          <div className="page play-resume-wrap">
            <div className="card resume-card">
              <Icon name="play" size={18} />
              <span className="grow">
                <strong>You have an unfinished game vs {botById(saved.setup.botId).name}</strong>
                <span className="muted small block">
                  {saved.sans.length} moves played{saved.setup.openingId ? ` · ${getBook(saved.setup.openingId)?.name ?? ''}` : ''}
                </span>
              </span>
              <span className="btn-row">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setSetup(saved.setup);
                    setResumeWith(saved);
                    setGame((g) => g + 1);
                  }}
                >
                  Resume
                </Button>
                <Button size="sm" variant="ghost" onClick={discard}>
                  Discard
                </Button>
              </span>
            </div>
          </div>
        )}
        <SetupView
          setup={setup}
          onChange={setSetup}
          onStart={() => {
            discard();
            setGame((g) => g + 1);
          }}
        />
      </>
    );
  return (
    <Game
      key={game}
      setup={setup}
      initial={resumeWith}
      onRematch={() => {
        discard();
        setGame((g) => g + 1);
      }}
      onSettings={() => {
        setSaved(readResume<SavedGame>(GAME_KEY, 7 * 86400000));
        setResumeWith(null);
        setGame(0);
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Setup                                                               */
/* ------------------------------------------------------------------ */

function BotAvatar({ bot, size = 40 }: { bot: Bot; size?: number }) {
  return (
    <span className="bot-avatar" style={{ width: size, height: size, background: bot.colour }} aria-hidden>
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58}>
        <rect x="5" y="7" width="14" height="11" rx="4" fill="#fff" opacity=".95" />
        <circle cx="9.5" cy="12.3" r="1.6" fill={bot.colour} />
        <circle cx="14.5" cy="12.3" r="1.6" fill={bot.colour} />
        <rect x="11.2" y="3.2" width="1.6" height="4" rx=".8" fill="#fff" />
        <circle cx="12" cy="3.2" r="1.5" fill="#fff" />
      </svg>
    </span>
  );
}

function SetupView({ setup, onChange, onStart }: { setup: Setup; onChange: (s: Setup) => void; onStart: () => void }) {
  const set = (p: Partial<Setup>) => onChange({ ...setup, ...p });
  const book = setup.openingId ? getBook(setup.openingId) : null;
  const seen = book ? seenCount(book) : null;
  const { connected } = useExplorerSource();
  const history = useMemo(readHistory, []);
  const record = (botId: string) => {
    const g = history.filter((h) => h.bot === botId);
    return g.length ? `${g.filter((x) => x.result === 'win').length}–${g.filter((x) => x.result === 'draw').length}–${g.filter((x) => x.result === 'loss').length}` : '';
  };
  const sorted = useMemo(() => [...OPENINGS].sort((a, b) => a.name.localeCompare(b.name)), []);

  return (
    <div className="page play-setup">
      <h1>Play a bot</h1>
      <p className="muted lead-sm">
        Practise an opening against a bot that plays the moves real players choose. Turn the coach on and it stops you after a mistake to
        explain what went wrong and what to play instead.
      </p>

      <div className="card play-card">
        {setup.scout ? (
          <div className="scout-spar">
            <span className="icon-badge"><Icon name="eye" size={18} /></span>
            <span className="grow">
              <strong>Sparring with {setup.scout.user}’s openings</strong>
              <span className="muted small block">The bot plays the moves they play, as often as they play them – then plays on at its level.</span>
            </span>
            <button className="icon-btn" aria-label="Stop sparring" onClick={() => set({ scout: undefined })}>
              <Icon name="x" />
            </button>
          </div>
        ) : (
        <label className="field">
          <span className="field-label">Opening to practise</span>
          <select
            value={setup.openingId}
            onChange={(e) => {
              const o = OPENINGS.find((x) => x.id === e.target.value);
              set({ openingId: e.target.value, side: o ? o.side : setup.side, lineId: '', replies: setup.replies === 'line' ? 'common' : setup.replies });
            }}
          >
            <option value="">Any opening – just play</option>
            <optgroup label="Openings for White">
              {sorted
                .filter((o) => o.side === 'w')
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Openings for Black">
              {sorted
                .filter((o) => o.side === 'b')
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </optgroup>
          </select>
        </label>
        )}

        <div className="field">
          <span className="field-label">You play</span>
          <div className="seg">
            {(['w', 'b'] as Side[]).map((s) => (
              <button key={s} className={setup.side === s ? 'active' : ''} onClick={() => set({ side: s })}>
                <span className={`dot side-${s}`} /> {sideName(s)}
              </button>
            ))}
          </div>
        </div>

        {book && (
          <div className="field">
            <span className="field-label">The bot’s replies</span>
            <div className="seg seg-wrap">
              <button className={setup.replies === 'common' ? 'active' : ''} onClick={() => set({ replies: 'common' })}>
                Most common moves
              </button>
              <button className={setup.replies === 'all' ? 'active' : ''} onClick={() => set({ replies: 'all' })}>
                Every variation
              </button>
              <button className={setup.replies === 'line' ? 'active' : ''} onClick={() => set({ replies: 'line', lineId: setup.lineId || book.lines[1]?.id || 'main' })}>
                One variation
              </button>
            </div>
            <p className="muted xsmall no-margin">
              {setup.replies === 'common'
                ? `Picks moves in proportion to how often they are played (${connected ? 'Lichess games at the bot’s level' : 'master games – connect Lichess in Settings for online games'}).`
                : setup.replies === 'all'
                  ? `Steers into the library’s variations, favouring ones you haven’t met yet${seen ? ` (${seen.practised} of ${seen.total} practised)` : ''}.`
                  : 'Follows the variation you pick, as long as you do.'}
            </p>
            {setup.replies === 'line' && (
              <select value={setup.lineId} onChange={(e) => set({ lineId: e.target.value })}>
                {book.lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <div className="field">
          <span className="field-label">Opponent</span>
          <div className="bot-grid">
            {BOTS.map((b) => (
              <button key={b.id} className={`bot-pick ${setup.botId === b.id ? 'active' : ''}`} onClick={() => set({ botId: b.id })}>
                <BotAvatar bot={b} />
                <span className="bot-pick-text">
                  <strong>{b.name}</strong> <span className="muted small">{b.tag}</span>
                  <span className="xsmall muted">{b.blurb}</span>
                  {record(b.id) && <span className="xsmall">Your record (W–D–L): {record(b.id)}</span>}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Time control</span>
          <div className="chips">
            {TIMES.map((t) => (
              <button key={t} className={`chip ${setup.time === t ? 'active' : ''}`} onClick={() => set({ time: t })}>
                {timeLabel(t)}
              </button>
            ))}
          </div>
        </div>

        <label className="toggle-row">
          <input type="checkbox" checked={setup.coach} onChange={(e) => set({ coach: e.target.checked })} />
          <span>
            <strong>Coach</strong>
            <span className="muted small"> – stops after a mistake or a move out of the book, explains why, and lets you take it back. The clock pauses meanwhile.</span>
          </span>
        </label>

        <Button variant="primary" icon="play" onClick={onStart} className="play-start">
          Start the game
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The game                                                            */
/* ------------------------------------------------------------------ */

interface Clock {
  w: number;
  b: number;
  inc: number;
  running: Side | null;
  since: number;
}
const parseTime = (t: string): Clock | null => {
  if (!t) return null;
  const [m, i] = t.split('+').map(Number);
  return { w: m * 60000, b: m * 60000, inc: i * 1000, running: null, since: 0 };
};
const clockText = (ms: number) => {
  const s = Math.max(0, ms) / 1000;
  if (s < 10) return `0:0${s.toFixed(1)}`;
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r < 10 ? '0' : ''}${r}`;
};

interface Result {
  winner: Side | null;
  reason: string;
}

interface TrapAlert {
  trap: Trap;
  /** Ply of the user's punishing move. */
  ply: number;
  status: 'waiting' | 'progress' | 'done' | 'missed';
  share?: number;
}

function gameOver(c: Chess): Result | null {
  if (c.isCheckmate()) return { winner: c.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' };
  if (c.isStalemate()) return { winner: null, reason: 'stalemate' };
  if (c.isInsufficientMaterial()) return { winner: null, reason: 'insufficient material' };
  if (c.isThreefoldRepetition()) return { winner: null, reason: 'threefold repetition' };
  if (c.isDrawByFiftyMoves()) return { winner: null, reason: 'the fifty-move rule' };
  return null;
}

const KIND_LABEL: Record<CoachNote['kind'], string> = {
  blunder: 'Blunder',
  mistake: 'Mistake',
  inaccuracy: 'Inaccuracy',
  book: 'Out of book',
  trap: 'Trap!',
};

function Game({ setup, initial, onRematch, onSettings }: { setup: Setup; initial?: SavedGame | null; onRematch: () => void; onSettings: () => void }) {
  // Phones: the game gets the whole screen (the bar above has End game).
  useFocusMode(true);
  const bot = botById(setup.botId);
  const me = setup.side;
  const botSide: Side = me === 'w' ? 'b' : 'w';
  const book = useMemo(() => (setup.openingId ? getBook(setup.openingId) : null), [setup.openingId]);
  const { connected } = useExplorerSource();
  const src = useMemo(() => botSource(bot, connected), [bot, connected]);
  const scoutGames = useScoutGames(setup.scout);
  const personal = useMemo(() => {
    if (!scoutGames) return undefined;
    const idx = moveIndex(scoutGames, botSide);
    return (s: string[]) => movesAt(idx, fenAfter(s));
  }, [scoutGames, botSide]);

  const [sans, setSans] = useState<string[]>(initial?.sans ?? []);
  const [result, setResult] = useState<Result | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [note, setNote] = useState<CoachNote | null>(null);
  const [notes, setNotes] = useState<CoachNote[]>(initial?.notes ?? []);
  const [showBetter, setShowBetter] = useState(false);
  const [hintArrow, setHintArrow] = useState<{ fen: string; san: string } | null>(null);
  const [lastBot, setLastBot] = useState<(BotChoice & { ply: number }) | null>(null);
  const [trapAlert, setTrapAlert] = useState<TrapAlert | null>(null);
  const [botError, setBotError] = useState<string | null>(null);
  const clock = useRef<Clock | null>(initial?.clock ? { ...initial.clock, running: null, since: 0 } : parseTime(setup.time));
  const [, setTick] = useState(0);
  const trapRolls = useRef(new Map<string, boolean>());
  const pre = useRef<{ fen: string; p: Promise<BotLine[]> } | null>(null);
  const token = useRef(0);

  const fen = useMemo(() => fenAfter(sans), [sans]);
  const turn: Side = sans.length % 2 === 0 ? 'w' : 'b';
  const paused = reviewing || !!note;
  const over = !!result;
  const myTurn = turn === me && !over && !paused;

  // ---- clock ----
  const clk = clock.current;
  const now = Date.now();
  const left = (s: Side) => (clk ? clk[s] - (clk.running === s ? now - clk.since : 0) : 0);
  useEffect(() => {
    const c = clock.current;
    if (!c) return;
    const run: Side | null = over || paused || sans.length < 1 ? null : turn; // the clock starts after White's first move
    if (c.running && c.running !== run) {
      c[c.running] -= Date.now() - c.since;
    }
    if (run && c.running !== run) c.since = Date.now();
    c.running = run;
  }, [turn, over, paused, sans.length]);
  useEffect(() => {
    if (!clk || over) return;
    const t = setInterval(() => {
      setTick((x) => x + 1);
      const c = clock.current!;
      if (c.running && c[c.running] - (Date.now() - c.since) <= 0) {
        c[c.running] = 0;
        const loser = c.running;
        c.running = null;
        setResult({ winner: loser === 'w' ? 'b' : 'w', reason: 'time' });
      }
    }, 200);
    return () => clearInterval(t);
  }, [clk, over]);

  const applyMove = (san: string, mover: Side) => {
    const c = clock.current;
    if (c && c.running === mover) {
      c[mover] -= Date.now() - c.since;
      c[mover] += c.inc;
      c.since = Date.now();
    }
    const next = [...sans, san];
    setSans(next);
    const g = new Chess(fenAfter(next));
    const r = gameOver(g);
    if (r) setResult(r);
    return next;
  };

  // ---- keep your place: the game is saved after every move until it ends ----
  useEffect(() => {
    if (result || !sans.length) return;
    const c = clock.current;
    const left = (sd: Side) => (c ? c[sd] - (c.running === sd ? Date.now() - c.since : 0) : 0);
    writeResume<SavedGame>(GAME_KEY, { setup, sans, notes, clock: c ? { w: left('w'), b: left('b'), inc: c.inc } : null });
    noteActivity({ kind: 'play', title: `Game vs ${bot.name}`, detail: `${book ? `${book.name} · ` : ''}move ${Math.ceil(sans.length / 2)}`, href: '#/play' });
  }, [sans, notes, result, setup, bot, book]);

  // ---- game end: save, count variations ----
  useEffect(() => {
    if (!result) return;
    clearResume(GAME_KEY);
    endActivity('play');
    playSound(result.winner === me ? 'solved' : result.winner ? 'failed' : 'complete');
    saveResult({ t: Date.now(), o: setup.openingId, bot: bot.id, side: me, result: result.winner === me ? 'win' : result.winner ? 'loss' : 'draw', m: sans.join(' ') });
    if (book) markLinesSeen(book, sans);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  // ---- the coach looks at the position while you think ----
  useEffect(() => {
    if (!setup.coach || turn !== me || over) return;
    if (pre.current?.fen !== fen) pre.current = { fen, p: analyse(fen, { depth: COACH_DEPTH, multipv: 3 }) };
  }, [fen, turn, me, over, setup.coach]);

  // ---- the bot moves ----
  useEffect(() => {
    if (turn !== botSide || over || paused) return;
    const my = ++token.current;
    const started = Date.now();
    setBotError(null);
    (async () => {
      let choice: BotChoice;
      try {
        choice = await chooseBotMove({ bot, botSide, sans, book, replies: setup.replies, lineId: setup.lineId, src, trapRolls: trapRolls.current, personal });
      } catch (e) {
        if (my === token.current) setBotError(e instanceof Error ? e.message : String(e));
        return;
      }
      // Think like a person: a short pause, shorter when the clock is low.
      const c = clock.current;
      const [lo, hi] = bot.think;
      let want = lo + Math.random() * (hi - lo);
      if (sans.length < 2) want = Math.min(want, 700);
      if (c) want = Math.min(want, Math.max(150, left(botSide) / 40));
      const wait = want - (Date.now() - started);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (my !== token.current) return;
      applyMove(choice.san, botSide);
      setLastBot({ ...choice, ply: sans.length });
      if (trapAlert?.status === 'progress' && trapAlert.trap.moves.split(' ')[sans.length] !== choice.san) setTrapAlert({ ...trapAlert, status: 'done' });
      if (choice.why === 'trap' && choice.trap) setTrapAlert({ trap: choice.trap, ply: sans.length + 1, status: 'waiting', share: choice.share });
    })();
    return () => {
      token.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, over, paused, sans]);

  // ---- your move ----
  const onMove = (from: string, to: string) => {
    if (!myTurn) return false;
    const res = tryMove(fen, from, to);
    if (!res) return false;
    const before = fen;
    const sansBefore = sans;
    const ply = sans.length;
    setShowBetter(false);
    setHintArrow(null);
    const next = applyMove(res.san, me);

    // A trap the bot fell into: did you find the punishment?
    if (trapAlert && (trapAlert.status === 'waiting' || trapAlert.status === 'progress') && trapAlert.ply === ply) {
      const tm = trapAlert.trap.moves.split(' ');
      if (res.san === tm[ply]) setTrapAlert({ ...trapAlert, status: ply + 2 >= tm.length ? 'done' : 'progress', ply: ply + 2 });
      else setTrapAlert(trapAlert.status === 'waiting' ? { ...trapAlert, status: 'missed' } : null);
    }

    if (!setup.coach || gameOver(new Chess(fenAfter(next)))) return true;
    setReviewing(true);
    const prep = pre.current?.fen === before ? pre.current.p : undefined;
    (async () => {
      try {
        const n = await reviewMove({ fenBefore: before, san: res.san, ply, me, sansBefore, book, pre: prep ? await prep : undefined });
        if (n) {
          setNote(n);
          setNotes((all) => [...all.filter((x) => x.ply !== n.ply), n]);
          playSound('wrong');
        }
      } finally {
        setReviewing(false);
      }
    })();
    return true;
  };

  const takeBack = () => {
    token.current++;
    // Undo your last move (and the bot's reply after it).
    let n = sans.length;
    if (n && (n - 1) % 2 !== (me === 'w' ? 0 : 1)) n--; // last move was the bot's
    if (n) n--;
    const better = note?.better && note.ply === n ? note.better : null;
    setSans(sans.slice(0, n));
    setResult(null);
    setNote(null);
    setShowBetter(false);
    setHintArrow(better ? { fen: fenAfter(sans.slice(0, n)), san: better } : null);
    if (trapAlert && trapAlert.ply >= n) setTrapAlert(trapAlert.ply - 1 >= n ? null : { ...trapAlert, status: 'waiting' });
  };

  const resign = () => setResult({ winner: botSide, reason: 'resignation' });

  // ---- arrows ----
  const shapes: DrawShape[] = [];
  if (note && showBetter && note.refutation?.[0]) {
    const sq = sanSquares(fen, note.refutation[0]);
    if (sq) shapes.push({ orig: sq[0] as Key, dest: sq[1] as Key, brush: 'red' });
  }
  if (hintArrow && hintArrow.fen === fen) {
    const sq = sanSquares(fen, hintArrow.san);
    if (sq) shapes.push({ orig: sq[0] as Key, dest: sq[1] as Key, brush: 'green' });
  }

  const line = book ? currentLine(book, sans) : null;
  const noteFor = (i: number) => notes.find((n) => n.ply === i);
  const bar = (side: Side) => {
    const isBot = side === botSide;
    return (
      <div className={`play-bar ${turn === side && !over ? 'to-move' : ''}`}>
        {isBot ? <BotAvatar bot={bot} size={30} /> : <span className={`you-dot side-${side}`} />}
        <span className="play-bar-name">
          <strong>{isBot ? bot.name : 'You'}</strong>
          <span className="muted xsmall">
            {sideName(side)}
            {isBot ? ` · ${bot.tag}` : ''}
          </span>
        </span>
        {isBot && turn === botSide && !over && !paused && (
          <span className="muted xsmall thinking">
            <span className="typing" /> thinking
          </span>
        )}
        {clk && <span className={`play-clock ${clk.running === side ? 'running' : ''} ${left(side) < 20000 ? 'low' : ''}`}>{clockText(left(side))}</span>}
      </div>
    );
  };

  const lastBotText = (() => {
    if (!lastBot || lastBot.ply !== sans.length - 1) return null;
    const mv = formatLine([lastBot.san], lastBot.ply);
    switch (lastBot.why) {
      case 'explorer':
        return `${bot.name} played ${mv} – chosen in ${Math.round((lastBot.share ?? 0) * 100)}% of ${sourceLabel(src, true)}.`;
      case 'book':
      case 'line':
        return `${bot.name} played ${mv}, a move from the library lines.`;
      case 'opening':
        return `${bot.name} played ${mv} to reach the opening.`;
      case 'scout':
        return `${mv} – what ${setup.scout?.user} plays here ${(lastBot.share ?? 0) >= 0.5 ? 'most of the time' : 'sometimes'}.`;
      case 'punish':
        return `${bot.name} played ${mv} – the punishment.`;
      default:
        return null;
    }
  })();

  const counts = notes.reduce<Record<string, number>>((a, n) => ((a[n.kind] = (a[n.kind] ?? 0) + 1), a), {});
  const summary = (['blunder', 'mistake', 'inaccuracy', 'book', 'trap'] as const)
    .filter((k) => counts[k])
    .map((k) => `${counts[k]} ${KIND_LABEL[k].toLowerCase()}${counts[k] > 1 && k !== 'book' ? 's' : ''}`)
    .join(', ');

  return (
    <div className="page play-page">
      <SessionBar
        title={setup.scout ? `vs ${setup.scout.user}’s openings` : `vs ${bot.name}`}
        detail={`${setup.scout ? `${bot.name} plays their moves` : book ? book.name : 'Free game'} · ${timeLabel(setup.time)}${over ? ' · finished' : ''}`}
        endLabel={over ? 'Close game' : 'End game'}
        onEnd={() => {
          if (!over && sans.length > 1 && !confirm('End this game? It won’t count as a result. (You can also resign or come back to it later.)')) return;
          clearResume(GAME_KEY);
          endActivity('play');
          onSettings();
        }}
      />
      <div className="board-layout">
        <div className="board-col">
          <BoardTop>
            <MoveStrip
              sans={sans}
              ply={sans.length}
              label={turn === me ? 'Your move' : `${bot.name} starts`}
              classFor={(i) => {
                const n = noteFor(i);
                return n ? (n.kind === 'book' ? 'draft' : 'mistake') : undefined;
              }}
            />
          </BoardTop>
          {bar(botSide)}
          <Board
            fen={fen}
            orientation={me}
            movable={myTurn ? me : null}
            onMove={onMove}
            lastMove={lastMoveSquares(sans)}
            shapes={shapes}
            evalBar={false}
          />
          {bar(me)}
        </div>
        <div className="side-col">
          <div className="card play-info">
            <div className="play-info-head">
              <div>
                <div className="h4">{book ? book.name : setup.scout ? `${setup.scout.user}’s openings` : 'Free game'}</div>
                <div className="muted xsmall">
                  {line && line.id !== 'main' ? `${line.name} · ` : ''}
                  {timeLabel(setup.time)} · vs {bot.name}
                  {setup.coach ? ' · coach on' : ''}
                </div>
              </div>
              <Button size="sm" icon="sliders" onClick={onSettings}>
                Settings
              </Button>
            </div>

            {botError && <p className="small warn-text">The bot couldn’t move: {botError}</p>}

            {reviewing && (
              <p className="muted small coach-wait">
                <span className="typing" /> The coach is checking your move…
              </p>
            )}

            {note && (
              <div className={`coach-card kind-${note.kind}`} role="status">
                <div className="coach-head">
                  <span className="coach-tag">{KIND_LABEL[note.kind]}</span>
                  <strong>{note.title}</strong>
                </div>
                <p>{note.text}</p>
                {note.bookText && (
                  <p className="small muted">
                    <strong>{note.better}:</strong> {note.bookText}
                  </p>
                )}
                {note.before !== undefined && note.after !== undefined && note.kind !== 'book' && note.kind !== 'trap' && (
                  <p className="xsmall muted">
                    Engine (for you): {scoreText(note.before)} with the best move, {scoreText(note.after)} after {formatLine([sans[note.ply]], note.ply)}.
                  </p>
                )}
                <div className="btn-row">
                  <Button variant="primary" size="sm" icon="retry" onClick={takeBack}>
                    Take back{note.better ? ' & try again' : ''}
                  </Button>
                  {note.refutation?.[0] && (
                    <Button size="sm" icon="eye" onClick={() => setShowBetter((x) => !x)}>
                      {showBetter ? 'Hide threat' : 'Show the threat'}
                    </Button>
                  )}
                  <Button size="sm" icon="right" onClick={() => setNote(null)}>
                    Play on
                  </Button>
                </div>
              </div>
            )}

            {trapAlert && !note && (
              <div className={`trap-alert status-${trapAlert.status}`}>
                {(trapAlert.status === 'done' || trapAlert.status === 'missed') && (
                  <button className="icon-btn trap-alert-x" onClick={() => setTrapAlert(null)} aria-label="Close">
                    <Icon name="x" size={14} />
                  </button>
                )}
                {trapAlert.status === 'waiting' && (
                  <>
                    <p>
                      <strong>
                        {bot.name} fell for it: {formatLine([trapAlert.trap.moves.split(' ')[trapAlert.ply - 1]], trapAlert.ply - 1)}
                      </strong>{' '}
                      is the mistake from the <a href={`#/traps/${trapAlert.trap.id}`}>{trapAlert.trap.name}</a>
                      {trapAlert.share ? ` – ${Math.round(trapAlert.share * 100)}% of players play it here` : ''}. Can you punish it?
                    </p>
                    <Button size="sm" icon="bulb" onClick={() => setHintArrow({ fen, san: trapAlert.trap.moves.split(' ')[trapAlert.ply] })}>
                      Show me
                    </Button>
                  </>
                )}
                {trapAlert.status === 'progress' && (
                  <>
                    <p>
                      <strong>That’s the punishment!</strong> Keep going – there is more to win.
                    </p>
                    <Button size="sm" icon="bulb" onClick={() => setHintArrow({ fen, san: trapAlert.trap.moves.split(' ')[trapAlert.ply] })}>
                      Show the next move
                    </Button>
                  </>
                )}
                {trapAlert.status === 'done' && (
                  <p>
                    <strong>Punished!</strong> {trapAlert.trap.payoff ?? trapAlert.trap.result}
                  </p>
                )}
                {trapAlert.status === 'missed' && (
                  <p>
                    That lets {bot.name} off the hook. The punishment was{' '}
                    <strong>{formatLine([trapAlert.trap.moves.split(' ')[trapAlert.ply]], trapAlert.ply)}</strong> –{' '}
                    <a href={`#/traps/${trapAlert.trap.id}`}>see the trap</a>.
                  </p>
                )}
              </div>
            )}

            {!note && !trapAlert && lastBotText && <p className="muted small play-botmove">{lastBotText}</p>}

            {result && (
              <div className="complete play-result">
                <div className="complete-head">
                  <span className="complete-icon">
                    <Icon name={result.winner === me ? 'crown' : result.winner ? 'flag' : 'check'} size={18} />
                  </span>
                  <div>
                    <strong>
                      {result.winner === me ? 'You won' : result.winner ? `${bot.name} won` : 'Draw'} – {result.reason === 'time' ? 'on time' : `by ${result.reason}`}.
                    </strong>
                    <div className="muted small">{setup.coach ? (summary ? `Coach notes: ${summary}.` : 'No coach notes – clean play!') : `${Math.ceil(sans.length / 2)} moves.`}</div>
                  </div>
                </div>
                <div className="btn-row">
                  <Button variant="primary" icon="retry" onClick={onRematch}>
                    Play again
                  </Button>
                  <LinkButton href={`#/analysis?moves=${sans.join(',')}`} icon="compass">
                    Analyse the game
                  </LinkButton>
                </div>
              </div>
            )}

            <div className="hide-phone">
            <MoveList
              sans={sans}
              ply={sans.length}
              classFor={(i) => {
                const n = noteFor(i);
                return n ? (n.kind === 'book' ? 'draft' : 'mistake') : undefined;
              }}
              emptyText={turn === me ? 'Your move.' : `${bot.name} starts.`}
            />
            </div>

            {!result && (
              <div className="btn-row play-actions">
                {(!clk || setup.coach) && (
                  <Button size="sm" icon="retry" onClick={takeBack} disabled={!sans.length || reviewing}>
                    Take back
                  </Button>
                )}
                <Button size="sm" icon="flag" onClick={resign} disabled={!sans.length}>
                  Resign
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The scouted player's games (from the scout's cache, else fetched again). */
function useScoutGames(scout?: { site: Site; user: string }): PlayedGame[] | null {
  const [games, setGames] = useState<PlayedGame[] | null>(() => (scout ? cachedGames(scout.site, scout.user, SCOUT_GAMES) : null));
  useEffect(() => {
    if (!scout || games) return;
    const ctrl = new AbortController();
    loadGames(scout.site, scout.user, SCOUT_GAMES, undefined, ctrl.signal)
      .then((g) => !ctrl.signal.aborted && setGames(g))
      .catch(() => {});
    return () => ctrl.abort();
  }, [scout, games]);
  return games;
}
