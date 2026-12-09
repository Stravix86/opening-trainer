import { useMemo, useState } from 'react';
import { Button, Icon, LinkButton } from '../components/ui';
import { allEntries, SLOT_LABEL, slotOf, STYLES, styleInfo, type Entry, type Slot } from '../data/styles';
import type { StyleId } from '../data/types';
import { EntryCard } from './Discover';

/* Adapted from the Chess Mangrove League personality and opening quizzes. */

type Key = StyleId | 'theory';
interface Option {
  label: string;
  adds: Partial<Record<Key, number>>;
}
interface Question {
  q: string;
  options: Option[];
}

const QUESTIONS: Question[] = [
  {
    q: 'How do you like the game to start?',
    options: [
      { label: 'Open and sharp – pieces flying', adds: { aggressive: 2, tactical: 1 } },
      { label: 'Calm – build first, fight later', adds: { solid: 2, positional: 1 } },
      { label: 'The same set-up every game', adds: { system: 2 } },
    ],
  },
  {
    q: 'Would you give a pawn for a fast attack?',
    options: [
      { label: 'Yes, happily', adds: { gambit: 3, aggressive: 1 } },
      { label: 'Only if it’s clearly worth it', adds: { dynamic: 2 } },
      { label: 'No – I keep my pawns', adds: { solid: 2 } },
    ],
  },
  {
    q: 'How much opening theory are you happy to learn?',
    options: [
      { label: 'Lots – I enjoy knowing the lines', adds: { theory: 2 } },
      { label: 'Some – the main ideas', adds: {} },
      { label: 'As little as possible', adds: { system: 2, theory: -2 } },
    ],
  },
  {
    q: 'As Black, you’d rather…',
    options: [
      { label: 'Unbalance the game and play for a win', adds: { dynamic: 2, risky: 1 } },
      { label: 'Equalise safely, then outplay them', adds: { solid: 2, positional: 1 } },
      { label: 'Hit back in the centre straight away', adds: { tactical: 1, dynamic: 1 } },
    ],
  },
  {
    q: 'Which middlegame do you enjoy most?',
    options: [
      { label: 'Kings castled on opposite sides, both attacking', adds: { aggressive: 2, tactical: 1 } },
      { label: 'A slow squeeze with a better pawn structure', adds: { positional: 2 } },
      { label: 'A familiar plan I know by heart', adds: { system: 2 } },
    ],
  },
  {
    q: 'You sense a sacrifice. You can’t calculate it to the end, but it feels right. You…',
    options: [
      { label: 'Keep calculating – I only play it if it works', adds: { tactical: 2 } },
      { label: 'Play it. Some things you have to trust', adds: { risky: 2, gambit: 1 } },
      { label: 'Play a quiet move that keeps the idea for later', adds: { positional: 2 } },
      { label: 'Skip it and keep the small, safe edge', adds: { solid: 2 } },
    ],
  },
  {
    q: 'Your opponent plays a strange opening you’ve never seen. You…',
    options: [
      { label: 'Think hard – there must be a concrete punishment', adds: { tactical: 2 } },
      { label: 'Ignore it and play my usual set-up', adds: { system: 2 } },
      { label: 'Grab the centre and attack before they settle', adds: { aggressive: 2 } },
      { label: 'Answer with a gambit of my own', adds: { gambit: 2, risky: 1 } },
    ],
  },
  {
    q: 'How do you feel about surprising opponents with offbeat lines?',
    options: [
      { label: 'Love it – get them out of book early', adds: { rare: 3, risky: 1 } },
      { label: 'Now and then', adds: { rare: 1 } },
      { label: 'I prefer proven main lines', adds: { positional: 1, solid: 1, rare: -2 } },
    ],
  },
  {
    q: 'Which win would you be proudest of?',
    options: [
      { label: 'A gambit on move three that blew them off the board', adds: { gambit: 2, aggressive: 1 } },
      { label: 'A quiet move that turned out to win by force', adds: { tactical: 2 } },
      { label: 'A 60-move squeeze from a tiny edge', adds: { positional: 2, solid: 1 } },
      { label: 'A wild game I could have lost', adds: { dynamic: 2, risky: 1 } },
    ],
  },
  {
    q: 'What do you mostly play?',
    options: [
      { label: 'Bullet or blitz', adds: { system: 1, gambit: 1, rare: 1 } },
      { label: 'Rapid', adds: { dynamic: 1 } },
      { label: 'Longer games', adds: { theory: 1, positional: 1 } },
    ],
  },
  {
    q: 'What is your rating (Lichess or Chess.com rapid/blitz)?',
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

const KEY = 'ot.quiz.v1';
const KEYS: Key[] = [...STYLES.map((s) => s.id), 'theory'];

function score(answers: number[]): Record<Key, number> {
  const out = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Key, number>;
  answers.forEach((a, i) => {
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
              <p className="lead">Eleven quick questions about how you like to play. Every answer is a good way to play – pick the one you’d honestly choose.</p>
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
        <div className="quiz-opts">
          {q.options.map((o, i) => (
            <button key={o.label} className="quiz-opt" onClick={() => onAnswer(i)}>
              <span className="quiz-letter">{String.fromCharCode(65 + i)}</span>
              {o.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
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
