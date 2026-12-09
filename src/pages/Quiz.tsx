import { useMemo, useState } from 'react';
import { Button, Icon, LinkButton } from '../components/ui';
import { allEntries, SLOT_LABEL, slotOf, STYLES, styleInfo, type Entry, type Slot } from '../data/styles';
import { DILEMMAS, INFO, POSITIONS, SELF, type QuizKey, type QuizQuestion } from '../data/quizPool';
import { EntryCard } from './Discover';
import { Board } from '../components/Board';
import { fenAfter, formatLine, lastMoveSquares } from '../lib/chess';

/* Adapted from the Chess Mangrove League personality and opening quizzes. */

type Key = QuizKey;
type Question = QuizQuestion;

const KEY = 'ot.quiz.v3';
const SEEN_KEY = 'ot.quiz.seen';
/** Per run: 5 positions, 4 dilemmas + 1 generated opening choice, 4 about yourself, then 2 background. */
const MIX = { pos: 5, dil: 4, self: 4 };

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Unseen questions first; once a group is used up, its history starts again. */
function draw(group: Question[], n: number, seen: Set<string>): Question[] {
  const fresh = shuffle(group.filter((q) => !seen.has(q.id)));
  if (fresh.length >= n) return fresh.slice(0, n);
  for (const q of group) seen.delete(q.id);
  const taken = new Set(fresh.map((q) => q.id));
  return [...fresh, ...shuffle(group.filter((q) => !taken.has(q.id))).slice(0, n - fresh.length)];
}

/** A fresh question built from the library: four real lines, pick the one you’d play. Almost never the same twice. */
function openingChoice(): Question {
  const slot = shuffle<Slot>(['white', 'vsE4', 'vsD4'])[0];
  const pool = shuffle(allEntries().filter((e) => slotOf(e.opening) === slot && e.styles.length));
  const picked: Entry[] = [];
  const leads = new Set<string>();
  for (const e of pool) {
    if (picked.some((p) => p.opening.id === e.opening.id) || leads.has(e.styles[0])) continue;
    picked.push(e);
    leads.add(e.styles[0]);
    if (picked.length === 4) break;
  }
  const q = slot === 'white' ? 'You have White. Which of these would you rather have on the board tonight?' : slot === 'vsE4' ? 'Against 1.e4 – which of these would you rather play as Black?' : 'Against 1.d4 – which of these would you rather play as Black?';
  return {
    id: 'gen',
    kind: 'do',
    q,
    options: picked.map((e) => ({
      label: e.variation.name === e.opening.name ? e.opening.name : `${e.opening.name}: ${e.variation.name}`,
      sub: (() => {
        const m = e.variation.moves.split(' ');
        return formatLine(m.slice(0, 10)) + (m.length > 10 ? ' …' : '');
      })(),
      adds: { ...Object.fromEntries(e.styles.map((st) => [st, 1])), theory: e.variation.ratings.theory - 3 },
    })),
  };
}

function newRun(): Question[] {
  let seen: Set<string>;
  try {
    seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'));
  } catch {
    seen = new Set();
  }
  const body = shuffle([...draw(POSITIONS, MIX.pos, seen), ...draw(DILEMMAS, MIX.dil, seen), ...draw(SELF, MIX.self, seen), openingChoice()]);
  // Start with a question about yourself, so the quiz eases in.
  const firstSay = body.findIndex((q) => q.kind === 'say');
  if (firstSay > 0) body.unshift(...body.splice(firstSay, 1));
  for (const q of body) if (q.id !== 'gen') seen.add(q.id);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
  } catch {
    /* ignore */
  }
  return [...body.map((q) => ({ ...q, options: shuffle(q.options) })), ...INFO];
}

const KEYS: Key[] = [...STYLES.map((s) => s.id), 'theory'];

function score(qs: Question[], answers: number[], kind?: Question['kind']): Record<Key, number> {
  const out = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Key, number>;
  answers.forEach((a, i) => {
    if (kind && qs[i]?.kind !== kind) return;
    for (const [k, v] of Object.entries(qs[i]?.options[a]?.adds ?? {})) out[k as Key] += v as number;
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
  const saved = useMemo(() => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || 'null');
      return v && Array.isArray(v.qs) && Array.isArray(v.answers) ? (v as { qs: Question[]; answers: number[] }) : null;
    } catch {
      return null;
    }
  }, []);
  const [qs, setQs] = useState<Question[]>(() => saved?.qs ?? newRun());
  const [answers, setAnswers] = useState<number[]>(() => saved?.answers ?? []);
  const done = answers.length >= qs.length;
  const answer = (i: number) =>
    setAnswers((a) => {
      const next = [...a, i];
      if (next.length >= qs.length)
        try {
          localStorage.setItem(KEY, JSON.stringify({ qs, answers: next }));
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
    setQs(newRun());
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
        <Result qs={qs} answers={answers} onRestart={restart} />
      ) : (
        <>
          {answers.length === 0 && (
            <div className="quiz-intro">
              <h1>Which openings suit you?</h1>
              <p className="lead">Sixteen questions, drawn from a pool of over a hundred – you’ll rarely see the same one twice. Some show a position: every option is playable, so there’s no right answer to spot – pick what you’d actually play, not what sounds best. Your choices may say more about you than your self-description does.</p>
            </div>
          )}
          <QuestionCard qs={qs} n={answers.length} onAnswer={answer} onBack={() => setAnswers((a) => a.slice(0, -1))} />
        </>
      )}
    </div>
  );
}

function QuestionCard({ qs, n, onAnswer, onBack }: { qs: Question[]; n: number; onAnswer: (i: number) => void; onBack: () => void }) {
  const q = qs[n];
  return (
    <section className="card quiz-card">
      <div className="quiz-progress">
        <button className="icon-btn" onClick={onBack} disabled={!n} aria-label="Previous question">
          <Icon name="left" />
        </button>
        <div className="quiz-bar">
          <span style={{ transform: `scaleX(${n / qs.length})` }} />
        </div>
        <span className="mono small">
          {n + 1}/{qs.length}
        </span>
      </div>
      <div key={n} className="quiz-q-anim">
        <h2 className="quiz-q">{q.q}</h2>
        {q.moves !== undefined && (
          <div className="quiz-board">
            <Board preview fen={fenAfter(q.moves.split(' ').filter(Boolean))} orientation={q.side ?? 'w'} lastMove={lastMoveSquares(q.moves.split(' ').filter(Boolean))} evalBar={false} />
            {q.moves && <span className="muted xsmall mono">{formatLine(q.moves.split(' '))}</span>}
          </div>
        )}
        <div className="quiz-opts">
          {q.options.map((o, i) => (
            <button key={o.label} className="quiz-opt" onClick={() => onAnswer(i)}>
              <span className="quiz-letter">{String.fromCharCode(65 + i)}</span>
              <span className="quiz-opt-text">
                <span className={q.moves !== undefined ? 'mono quiz-move' : ''}>{o.label}</span>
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
function giveaways(qs: Question[], answers: number[]): string[] {
  const said = score(qs, answers, 'say');
  const did = score(qs, answers, 'do');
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

function Result({ qs, answers, onRestart }: { qs: Question[]; answers: number[]; onRestart: () => void }) {
  const prof = useMemo(() => score(qs, answers), [qs, answers]);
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
  const tells = useMemo(() => giveaways(qs, answers), [qs, answers]);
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
