import { useMemo, useState } from 'react';
import { Button, Icon, LinkButton } from '../components/ui';
import { allEntries, SLOT_LABEL, slotOf, STYLES, styleInfo, type Entry, type Slot } from '../data/styles';
import type { StyleId } from '../data/types';
import { EntryCard } from './Discover';
import { Board } from '../components/Board';
import { fenAfter, formatLine, lastMoveSquares } from '../lib/chess';

/* Adapted from the Chess Mangrove League personality and opening quizzes. */

type Key = StyleId | 'theory';
interface Option {
  label: string;
  /** A short line under the label – neutral, so no answer looks "right". */
  sub?: string;
  adds: Partial<Record<Key, number>>;
}
interface Question {
  q: string;
  /** say = how you describe yourself; do = what you actually choose; info = background. */
  kind: 'say' | 'do' | 'info';
  /** Optional position: the board shows it after these moves. */
  moves?: string;
  side?: 'w' | 'b';
  note?: string;
  options: Option[];
}

/*
 * Two kinds of question on purpose. "say" questions ask how you see yourself; "do" questions
 * put you in a position or a dilemma where every option is reasonable. The result compares the
 * two – what people choose often says more than how they describe themselves.
 */
const QUESTIONS: Question[] = [
  {
    q: 'Be honest: how do you want your games to feel?',
    kind: 'say',
    options: [
      { label: 'Like a knife fight', sub: 'Sharp from the first moves', adds: { aggressive: 2, tactical: 1 } },
      { label: 'Like a slow squeeze', sub: 'Pressure that builds until something gives', adds: { positional: 2, solid: 1 } },
      { label: 'Like home', sub: 'Familiar structures, familiar plans', adds: { system: 2 } },
      { label: 'Like a puzzle they’ve never seen', sub: 'Get them thinking early', adds: { rare: 2, risky: 1 } },
    ],
  },
  {
    q: 'White to play. Black has just given check. All four moves are playable – which do you choose?',
    kind: 'do',
    moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+',
    side: 'w',
    options: [
      { label: 'Bd2', sub: 'Block, trade bishops, keep the big centre', adds: { solid: 2, positional: 1 } },
      { label: 'Nc3', sub: 'Allow ...Nxe4 and play for the initiative', adds: { gambit: 2, tactical: 2, theory: 1 } },
      { label: 'Nbd2', sub: 'Block with the knight and keep everything on', adds: { positional: 1, system: 1 } },
      { label: 'Kf1', sub: 'Step aside – no trades, no gambit', adds: { risky: 2, rare: 2 } },
    ],
  },
  {
    q: 'You’re White against the Najdorf. Pick your sixth move.',
    kind: 'do',
    moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
    side: 'w',
    options: [
      { label: 'Be3', sub: 'Then f3, Qd2 and castle long', adds: { aggressive: 2, tactical: 1, theory: 1 } },
      { label: 'Be2', sub: 'Then castle short and manoeuvre', adds: { positional: 2, solid: 1 } },
      { label: 'Bg5', sub: 'Pin the knight and go straight into the main line', adds: { tactical: 2, theory: 2, risky: 1 } },
      { label: 'h3', sub: 'A quiet move that leaves Black’s preparation behind', adds: { rare: 2, system: 1, theory: -1 } },
    ],
  },
  {
    q: 'The engine shows two moves. A keeps a small edge (+0.3) in a quiet position. B is slightly worse (−0.2) but both kings get exposed and the game turns wild. Equal time, rated game.',
    kind: 'do',
    options: [
      { label: 'A, every time', sub: 'An edge is an edge', adds: { solid: 2, positional: 1 } },
      { label: 'B', sub: 'The engine isn’t the one sitting opposite me', adds: { dynamic: 2, risky: 2 } },
      { label: 'It depends who I’m playing', sub: 'A against stronger, B against weaker', adds: { dynamic: 1, tactical: 1 } },
    ],
  },
  {
    q: 'Your opponent opens 1.d4 d5 2.c4 and waits. You’re Black.',
    kind: 'do',
    moves: 'd4 d5 c4',
    side: 'b',
    options: [
      { label: '...e6', sub: 'Hold d5 with a pawn chain', adds: { solid: 2, positional: 1 } },
      { label: '...c6', sub: 'Hold d5 and keep the light bishop free', adds: { solid: 1, positional: 2 } },
      { label: '...dxc4', sub: 'Take the pawn now, hit the centre later', adds: { dynamic: 2, theory: 1 } },
      { label: '...e5', sub: 'Give a pawn back at once', adds: { gambit: 2, risky: 1, rare: 1 } },
      { label: '...Nc6', sub: 'Pieces before pawns', adds: { rare: 2, dynamic: 1 } },
    ],
  },
  {
    q: 'You have 40 seconds. Your opponent has 4 minutes. Your position is slightly worse but complicated.',
    kind: 'do',
    options: [
      { label: 'Trade pieces and try to hold', adds: { solid: 2 } },
      { label: 'Keep it messy', sub: 'Their extra time is worth less in chaos', adds: { risky: 2, dynamic: 1 } },
      { label: 'Play a safe move every time, instantly', adds: { system: 1, positional: 1 } },
      { label: 'Sacrifice something and make them use their time', adds: { gambit: 1, tactical: 1, aggressive: 1 } },
    ],
  },
  {
    q: 'You’re winning. You spot a queen sacrifice that mates in four. A plain move also wins – in about 25 moves.',
    kind: 'do',
    options: [
      { label: 'Sacrifice. That’s why I play', adds: { aggressive: 2, risky: 1 } },
      { label: 'Check the mate twice, then sacrifice', adds: { tactical: 2 } },
      { label: 'Plain move. A win is a win', adds: { solid: 2, positional: 1 } },
    ],
  },
  {
    q: 'Which of these positions would you most like to have as White?',
    kind: 'do',
    options: [
      { label: 'Kings castled on opposite sides', sub: 'Both sides throwing pawns at the other king', adds: { aggressive: 2, tactical: 1 } },
      { label: 'An isolated queen’s pawn', sub: 'Active pieces now, a long-term weakness later', adds: { dynamic: 2, tactical: 1 } },
      { label: 'Queens off, better pawn structure', sub: 'Nothing is happening – for them', adds: { positional: 2, solid: 1 } },
      { label: 'A closed centre and a slow kingside build-up', adds: { system: 1, positional: 1, aggressive: 1 } },
    ],
  },
  {
    q: 'A friend sends you a “refutation” of your favourite opening.',
    kind: 'say',
    options: [
      { label: 'I study it that evening', adds: { theory: 2 } },
      { label: 'I switch openings – there’s always another', adds: { rare: 2 } },
      { label: 'I keep playing it – hardly anyone will know', adds: { system: 2, risky: 1 } },
      { label: 'I look for a fix with the engine', adds: { tactical: 1, theory: 1 } },
    ],
  },
  {
    q: 'White has played 1.e4. What do you answer – not what you think is best, what you’d actually play tonight?',
    kind: 'do',
    moves: 'e4',
    side: 'b',
    options: [
      { label: '...e5', adds: { solid: 1, positional: 1, theory: 1 } },
      { label: '...c5', adds: { dynamic: 2, aggressive: 1, theory: 2 } },
      { label: '...e6 or ...c6', adds: { solid: 2, positional: 1 } },
      { label: '...d5', adds: { system: 1, dynamic: 1, rare: 1 } },
      { label: '...Nf6, ...d6 or ...g6', adds: { rare: 1, dynamic: 1, risky: 1 } },
    ],
  },
  {
    q: 'Which loss stays with you longest?',
    kind: 'say',
    options: [
      { label: 'One where I played it safe and got ground down', adds: { aggressive: 2, dynamic: 1 } },
      { label: 'One where I gambled and it backfired', adds: { solid: 2 } },
      { label: 'A draw I should have converted', adds: { positional: 2 } },
      { label: 'A trap I’d seen before', adds: { theory: 2, system: 1 } },
    ],
  },
  {
    q: 'After 1.d4 Nf6 2.c4, you pick the battlefield.',
    kind: 'do',
    moves: 'd4 Nf6 c4',
    side: 'b',
    options: [
      { label: '...g6', sub: 'Let White build a centre, then attack it', adds: { dynamic: 2, aggressive: 1 } },
      { label: '...e6', sub: 'Keep options open – ...Bb4, ...b6 or ...d5', adds: { positional: 2, solid: 1 } },
      { label: '...c5', sub: 'Unbalance at once – sometimes a pawn down', adds: { gambit: 1, dynamic: 2 } },
      { label: '...e5', sub: 'A gambit almost nobody prepares for', adds: { gambit: 2, rare: 2 } },
      { label: '...d6', sub: 'A quiet set-up you can play every game', adds: { system: 2, solid: 1 } },
    ],
  },
  {
    q: 'Last round. You’re slightly better with 15 minutes each, and a draw wins you a prize. Your opponent offers one.',
    kind: 'do',
    options: [
      { label: 'Accept – the prize is the point', adds: { solid: 2 } },
      { label: 'Decline – I didn’t come here to draw', adds: { aggressive: 1, risky: 2 } },
      { label: 'Play on, but only with risk-free moves', adds: { positional: 2 } },
    ],
  },
  {
    q: 'Which compliment would you most like to hear after a game?',
    kind: 'say',
    options: [
      { label: '“What an attack!”', adds: { aggressive: 2 } },
      { label: '“You saw everything.”', adds: { tactical: 2 } },
      { label: '“That was pure technique.”', adds: { positional: 2, solid: 1 } },
      { label: '“I had no idea what was going on.”', adds: { rare: 1, risky: 1, dynamic: 1 } },
      { label: '“You knew that line cold.”', adds: { theory: 2, system: 1 } },
    ],
  },
  {
    q: 'What do you mostly play?',
    kind: 'info',
    options: [
      { label: 'Bullet or blitz', adds: { system: 1, gambit: 1, rare: 1 } },
      { label: 'Rapid', adds: { dynamic: 1 } },
      { label: 'Longer games', adds: { theory: 1, positional: 1 } },
    ],
  },
  {
    q: 'What is your rating (Lichess or Chess.com rapid/blitz)?',
    kind: 'info',
    options: [
      { label: 'Under 1000', adds: { system: 2, theory: -2 } },
      { label: '1000 – 1400', adds: { system: 1, theory: -1 } },
      { label: '1400 – 1800', adds: { theory: 1 } },
      { label: '1800 – 2200', adds: { theory: 2 } },
      { label: 'Over 2200', adds: { theory: 3 } },
      { label: 'Not sure / no rating yet', adds: {} },
    ],
  },
];

const KEY = 'ot.quiz.v2';
const KEYS: Key[] = [...STYLES.map((s) => s.id), 'theory'];

function score(answers: number[], kind?: Question['kind']): Record<Key, number> {
  const out = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Key, number>;
  answers.forEach((a, i) => {
    if (kind && QUESTIONS[i]?.kind !== kind) return;
    for (const [k, v] of Object.entries(QUESTIONS[i]?.options[a]?.adds ?? {})) out[k as Key] += v as number;
  });
  return out;
}

/** How well a line fits a profile: shared styles, plus how close its theory load is to what you want. */
function fit(e: Entry, prof: Record<Key, number>): number {
  const styleScore = e.styles.reduce((a, s) => a + Math.max(0, prof[s]), 0) / Math.sqrt(e.styles.length || 1);
  const wantTheory = Math.max(1, Math.min(5, 3 + prof.theory / 1.5));
  return styleScore - Math.abs(e.variation.ratings.theory - wantTheory) * 0.9 + (e.hasLesson ? 0.6 : 0);
}

export function QuizPage() {
  const [answers, setAnswers] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '[]');
    } catch {
      return [];
    }
  });
  const done = answers.length >= QUESTIONS.length;
  const answer = (i: number) =>
    setAnswers((a) => {
      const next = [...a, i];
      if (next.length >= QUESTIONS.length)
        try {
          localStorage.setItem(KEY, JSON.stringify(next));
        } catch {
          /* ignore */
        }
      return next;
    });
  const restart = () => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setAnswers([]);
  };

  return (
    <div className="page quiz-page">
      <nav className="crumbs">
        <a href="#/discover">Styles</a>
        <Icon name="right" size={14} />
        <span>Opening quiz</span>
      </nav>
      {done ? (
        <Result answers={answers} onRestart={restart} />
      ) : (
        <>
          {answers.length === 0 && (
            <div className="quiz-intro">
              <h1>Which openings suit you?</h1>
              <p className="lead">Sixteen questions. Some show a position: every option is playable, so there’s no right answer to spot – pick what you’d actually play, not what sounds best. Your choices may say more about you than your self-description does.</p>
            </div>
          )}
          <QuestionCard n={answers.length} onAnswer={answer} onBack={() => setAnswers((a) => a.slice(0, -1))} />
        </>
      )}
    </div>
  );
}

function QuestionCard({ n, onAnswer, onBack }: { n: number; onAnswer: (i: number) => void; onBack: () => void }) {
  const q = QUESTIONS[n];
  return (
    <section className="card quiz-card">
      <div className="quiz-progress">
        <button className="icon-btn" onClick={onBack} disabled={!n} aria-label="Previous question">
          <Icon name="left" />
        </button>
        <div className="quiz-bar">
          <span style={{ transform: `scaleX(${n / QUESTIONS.length})` }} />
        </div>
        <span className="mono small">
          {n + 1}/{QUESTIONS.length}
        </span>
      </div>
      <div key={n} className="quiz-q-anim">
        <h2 className="quiz-q">{q.q}</h2>
        {q.moves && (
          <div className="quiz-board">
            <Board preview fen={fenAfter(q.moves.split(' '))} orientation={q.side ?? 'w'} lastMove={lastMoveSquares(q.moves.split(' '))} evalBar={false} />
            <span className="muted xsmall mono">{formatLine(q.moves.split(' '))}</span>
          </div>
        )}
        <div className="quiz-opts">
          {q.options.map((o, i) => (
            <button key={o.label} className="quiz-opt" onClick={() => onAnswer(i)}>
              <span className="quiz-letter">{String.fromCharCode(65 + i)}</span>
              <span className="quiz-opt-text">
                <span className={q.moves ? 'mono quiz-move' : ''}>{o.label}</span>
                {o.sub && <span className="quiz-sub">{o.sub}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Where what you say about yourself and what you actually chose point different ways. */
function giveaways(answers: number[]): string[] {
  const said = score(answers, 'say');
  const did = score(answers, 'do');
  const styles = STYLES.map((s) => s.id);
  const top = (p: Record<Key, number>) => [...styles].sort((a, b) => p[b] - p[a])[0];
  const out: string[] = [];
  const s = top(said);
  const d = top(did);
  if (s !== d && said[s] > 0 && did[d] > 0 && did[s] < did[d] - 1)
    out.push(
      `You describe yourself as ${styleInfo(s).label.toLowerCase()}, but when you had to choose a move you chose like a ${styleInfo(d).label.toLowerCase()} player. Openings that suit the second may feel more natural than you expect.`,
    );
  else if (s === d && did[d] > 0) out.push(`What you say and what you choose agree: ${styleInfo(d).label.toLowerCase()} through and through.`);
  const risk = did.risky + did.gambit - did.solid;
  const saidRisk = said.risky + said.gambit + said.aggressive - said.solid;
  if (risk >= 3 && saidRisk <= 0 && d !== 'risky' && d !== 'gambit') out.push('You don’t talk like a risk-taker, but given the choice you kept picking the messier option.');
  if (risk <= -3 && saidRisk >= 2) out.push('You talk like an attacker, but in the positions and dilemmas you mostly picked the safe option. Nothing wrong with that – solid openings with clear attacking plans may suit you best.');
  if (did.theory >= 3 && said.theory <= 0) out.push('You picked the main, theory-heavy moves in the positions – you may enjoy learning lines more than you think.');
  if (did.theory <= -1 && said.theory >= 2) out.push('You say you like theory, but in practice you sidestepped the main lines. A set-up based repertoire could save you a lot of study.');
  return out;
}

function Result({ answers, onRestart }: { answers: number[]; onRestart: () => void }) {
  const prof = useMemo(() => score(answers), [answers]);
  const ranked = STYLES.map((s) => s.id).sort((a, b) => prof[b] - prof[a]);
  const top = styleInfo(ranked[0]);
  const second = prof[ranked[1]] >= prof[ranked[0]] - 1 && prof[ranked[1]] > 0 ? styleInfo(ranked[1]) : null;
  const entries = allEntries();
  const slots: Slot[] = ['white', 'vsE4', 'vsD4'];
  const picks = Object.fromEntries(
    slots.map((s) => {
      const list = entries.filter((e) => slotOf(e.opening) === s).map((e) => ({ e, f: fit(e, prof) }));
      list.sort((a, b) => b.f - a.f);
      // one pick per opening
      const seen = new Set<string>();
      const out: Entry[] = [];
      for (const { e } of list) {
        if (seen.has(e.opening.id)) continue;
        seen.add(e.opening.id);
        out.push(e);
        if (out.length === 3) break;
      }
      return [s, out];
    }),
  ) as Record<Slot, Entry[]>;
  const theoryWord = prof.theory >= 2 ? 'You’re happy to learn theory, so main lines are fair game.' : prof.theory <= -1 ? 'You prefer little theory, so the picks favour clear plans over long lines.' : 'You like a moderate amount of theory.';
  const tells = useMemo(() => giveaways(answers), [answers]);
  const why = (e: Entry) => {
    const shared = e.styles.filter((s) => prof[s] > 0).sort((a, b) => prof[b] - prof[a]).slice(0, 2);
    return shared.length ? `Fits your ${shared.map((s) => styleInfo(s).label.toLowerCase()).join(' and ')} side · theory ${e.variation.ratings.theory}/5.` : `Theory ${e.variation.ratings.theory}/5.`;
  };

  return (
    <div className="quiz-result">
      <section className="card quiz-persona">
        <span className="quiz-k">Your opening personality</span>
        <span className="style-icon big">
          <Icon name={top.icon} size={28} />
        </span>
        <h1>{top.persona}</h1>
        <p className="lead">{top.about}</p>
        {top.masters && (
          <p className="small">
            Masters known for it: <strong>{top.masters.join(', ')}</strong>
          </p>
        )}
        {second && (
          <p className="small muted">
            With a strong streak of <strong>{second.persona.replace('The ', '')}</strong> – {second.blurb.toLowerCase()}
          </p>
        )}
        <div className="persona-bars">
          {ranked.slice(0, 5).map((s) => (
            <div key={s} className="pbar">
              <span className="small">{styleInfo(s).label}</span>
              <span className="pbar-track">
                <span style={{ width: `${Math.max(4, (Math.max(0, prof[s]) / Math.max(1, prof[ranked[0]])) * 100)}%` }} />
              </span>
            </div>
          ))}
        </div>
        <p className="muted small">{theoryWord}</p>
        {tells.length > 0 && (
          <div className="quiz-tells">
            <strong>What your answers give away</strong>
            <ul>
              {tells.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="btn-row center">
          <LinkButton href={`#/discover?style=${top.id}`} icon="star">
            All {top.label.toLowerCase()} openings
          </LinkButton>
          <Button variant="ghost" icon="retry" onClick={onRestart}>
            Take it again
          </Button>
        </div>
      </section>

      {slots.map((s) => (
        <section key={s} className="slot-block">
          <h2 className="slot-title">{SLOT_LABEL[s]}</h2>
          <div className="entry-grid">
            {picks[s].map((e, i) => (
              <div key={e.opening.id} className={i === 0 ? 'top-pick' : ''}>
                {i === 0 && <span className="pick-badge">Best match</span>}
                <EntryCard e={e} why={why(e)} />
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="muted xsmall">Suggestions match your answers to our editorial style tags and theory ratings. They’re starting points, not verdicts – try a lesson and see what feels right.</p>
    </div>
  );
}
