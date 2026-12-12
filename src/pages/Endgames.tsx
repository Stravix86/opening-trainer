import { playSound } from '../lib/sound';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusMode } from '../lib/focus';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { Chess } from 'chess.js';
import { Board, parseShapes } from '../components/Board';
import { Button, EmptyState, Icon, LinkButton, Section, SideBadge, Tag } from '../components/ui';
import { sideName, tryMove, turnOf, type Side } from '../lib/chess';
import { getSource } from '../data/sources';
import { markEgSection, recordEgDrill, useStore, type EndgameProgress } from '../lib/store';
import { moverOutcome, outcome, probe, tbCovers, type TbResult } from '../lib/tablebase';
import { TOPICS, getTopic } from '../data/endgames';
import { CATEGORY_LABEL, LEVEL_LABEL, STAGE_LABEL, type EgCategory, type EgDrill, type EgSection, type EgTopic } from '../data/endgames/types';
import { replyFactor } from '../lib/settings';
import { SessionBar } from '../components/SessionBar';
import { noteActivity, readResume, writeResume } from '../lib/resume';

/* =====================================================================
   Progress helpers
   ===================================================================== */

export function topicStatus(t: EgTopic, p?: EndgameProgress) {
  const sections = t.sections.filter((s) => p?.sections.includes(s.id)).length;
  const clean = t.drills.filter((d) => p?.drills[d.id]?.clean).length;
  const solved = t.drills.filter((d) => p?.drills[d.id]?.solved).length;
  const total = t.sections.length + t.drills.length;
  const done = sections + clean;
  return { sections, clean, solved, total, done, mastered: done === total, started: sections + solved > 0 };
}

const CAT_ICON: Record<EgCategory, string> = { pawn: 'target', rook: 'layers', minor: 'compass', queen: 'crown', mate: 'king', principles: 'bulb' };

/* =====================================================================
   Browse
   ===================================================================== */

export function EndgamesPage({ id, sub }: { id?: string; sub?: string }) {
  if (id === 'practice') return <PracticePage />;
  const topic = id ? getTopic(id) : undefined;
  if (id && !topic)
    return (
      <div className="page narrow">
        <EmptyState icon="search" title="Endgame topic not found" action={<LinkButton href="#/endgames">All endgame topics</LinkButton>}>
          It may have been renamed.
        </EmptyState>
      </div>
    );
  if (topic) return <TopicPage key={topic.id} topic={topic} item={sub} />;
  return <Browse />;
}

function Browse() {
  const progress = useStore((s) => s.endgames);
  const [cat, setCat] = useState<EgCategory | 'all'>('all');
  const [level, setLevel] = useState<0 | 1 | 2 | 3>(0);
  const [hideDone, setHideDone] = useState(false);
  const list = TOPICS.filter(
    (t) => (cat === 'all' || t.category === cat) && (!level || t.level === level) && (!hideDone || !topicStatus(t, progress[t.id]).mastered),
  );
  const stats = TOPICS.map((t) => topicStatus(t, progress[t.id]));
  const mastered = stats.filter((s) => s.mastered).length;
  const started = stats.filter((s) => s.started && !s.mastered).length;
  const next = TOPICS.find((t) => !topicStatus(t, progress[t.id]).mastered);
  const canPractise = TOPICS.some((t) => topicStatus(t, progress[t.id]).started);

  const filtering = cat !== 'all' || level !== 0 || hideDone;
  const [showFilters, setShowFilters] = useState(filtering);
  const nextSt = next ? topicStatus(next, progress[next.id]) : undefined;
  const nextFirst = next ? (next.sections[0] ?? next.drills[0]) : undefined;

  return (
    <div className="page eg-page">
      <div className="page-head compact">
        <div>
          <h1>Endgames</h1>
          <p className="lead">The endings every player needs, one small step at a time.</p>
        </div>
      </div>

      <section className="card eg-next">
        {next && nextFirst ? (
          <a className="eg-next-board" href={`#/endgames/${next.id}`} aria-hidden tabIndex={-1}>
            <Board preview fen={nextFirst.fen} orientation={('learner' in nextFirst && nextFirst.learner) || turnOf(nextFirst.fen)} />
          </a>
        ) : null}
        <div className="eg-next-text">
          <span className="kicker">
            {mastered} of {TOPICS.length} mastered{started > 0 ? ` · ${started} in progress` : ''}
          </span>
          {next ? (
            <>
              <strong className="eg-next-title">{next.title}</strong>
              <span className="muted small clamp-2">{next.summary}</span>
              <div className="btn-row">
                <LinkButton variant="primary" icon="play" href={`#/endgames/${next.id}`}>
                  {nextSt?.started ? 'Continue' : 'Start'}
                </LinkButton>
                {canPractise && (
                  <LinkButton icon="retry" href="#/endgames/practice">
                    Mixed practice
                  </LinkButton>
                )}
              </div>
            </>
          ) : (
            <>
              <strong className="eg-next-title">Every topic mastered!</strong>
              <LinkButton icon="retry" href="#/endgames/practice">
                Keep sharp with mixed practice
              </LinkButton>
            </>
          )}
        </div>
      </section>

      <div className="eg-list-head">
        <h2 className="home-h2">All topics</h2>
        <button className={`eg-filter-btn ${showFilters ? 'open' : ''}`} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
          <Icon name="sliders" size={15} /> Filter
          {filtering && <span className="rb-due">on</span>}
        </button>
      </div>
      {showFilters && (
          <div className="eg-filters eg-filters-panel">
            <div className="chips chips-scroll">
              <button className={`chip ${cat === 'all' ? 'active' : ''}`} onClick={() => setCat('all')}>
                All topics
              </button>
              {(Object.keys(CATEGORY_LABEL) as EgCategory[]).map((c) => (
                <button key={c} className={`chip ${cat === c ? 'active' : ''}`} onClick={() => setCat(c)}>
                  {CATEGORY_LABEL[c]}
                </button>
              ))}
            </div>
            <div className="row-gap">
              <select className="select select-sm" value={level} onChange={(e) => setLevel(+e.target.value as 0 | 1 | 2 | 3)} aria-label="Level">
                <option value={0}>All levels</option>
                <option value={1}>Beginner</option>
                <option value={2}>Intermediate</option>
                <option value={3}>Advanced</option>
              </select>
              <label className="toggle">
                <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
                <span>Hide mastered</span>
              </label>
            </div>
          </div>
      )}

      {list.length === 0 && <p className="muted">No topics match these filters.</p>}
      <div className="eg-stage-list">
        {([1, 2, 3, 4] as const).map((st) => {
          const ts = list.filter((t) => t.stage === st);
          if (!ts.length) return null;
          const all = TOPICS.filter((t) => t.stage === st);
          const m = all.filter((t) => topicStatus(t, progress[t.id]).mastered).length;
          return (
            <Section
              key={st + (filtering ? '-f' : '')}
              id={filtering ? `eg-stage-f${st}` : `eg-stage-${st}`}
              defaultOpen={filtering || next?.stage === st || (!next && st === 1)}
              icon={m === all.length ? 'check' : undefined}
              title={
                <span className="eg-stage-t">
                  <span className="eg-stage-n">{st}</span> {STAGE_LABEL[st].title}
                </span>
              }
              summary={`${m}/${all.length} mastered`}
            >
              <p className="small muted eg-stage-about">{STAGE_LABEL[st].about}</p>
              <div className="eg-rows">
                {ts.map((t) => (
                  <TopicCard key={t.id} t={t} p={progress[t.id]} />
                ))}
              </div>
            </Section>
          );
        })}
      </div>
      <p className="muted xsmall">
        Positions and move verdicts: Lichess endgame tablebase (exact for up to 7 pieces). Explanations are original summaries of standard endgame
        theory; the few positions with more pieces were checked with Stockfish.
      </p>
    </div>
  );
}

function TopicCard({ t, p }: { t: EgTopic; p?: EndgameProgress }) {
  const st = topicStatus(t, p);
  const first = t.sections[0] ?? t.drills[0];
  const side = first ? (('learner' in first && first.learner) || turnOf(first.fen)) : 'w';
  return (
    <a href={`#/endgames/${t.id}`} className={`eg-card ${st.mastered ? 'mastered' : ''}`}>
      {first && (
        <div className="eg-card-board">
          <Board preview fen={first.fen} orientation={side} />
        </div>
      )}
      <div className="eg-card-body">
        <div className="eg-card-top">
          <span className="eg-cat">
            <Icon name={CAT_ICON[t.category]} size={13} /> {CATEGORY_LABEL[t.category]}
          </span>
          <span className={`eg-level l${t.level}`}>{LEVEL_LABEL[t.level]}</span>
        </div>
        <div className="eg-card-title">{t.title}</div>
        <p className="small muted clamp-2">{t.summary}</p>
        <div className="eg-card-foot">
          {st.mastered ? (
            <span className="ok-text small">
              <Icon name="check" size={14} /> Mastered
            </span>
          ) : st.started ? (
            <span className="small eg-accent">
              {st.done}/{st.total} done
            </span>
          ) : (
            <span className="small muted">
              {t.sections.length} lesson{t.sections.length !== 1 ? 's' : ''} · {t.drills.length} drill{t.drills.length !== 1 ? 's' : ''}
            </span>
          )}
          <div className="eg-mini">
            {Array.from({ length: st.total }, (_, i) => (
              <i key={i} className={i < st.done ? 'on' : ''} />
            ))}
          </div>
        </div>
      </div>
    </a>
  );
}

/* =====================================================================
   Topic page
   ===================================================================== */

type ItemRef = { kind: 'section'; s: EgSection } | { kind: 'drill'; d: EgDrill };

function TopicPage({ topic, item }: { topic: EgTopic; item?: string }) {
  // Phones: the trainer gets the whole screen (the bar above has End).
  useFocusMode(true);
  const progress = useStore((s) => s.endgames[topic.id]);
  const items: ItemRef[] = [...topic.sections.map((s) => ({ kind: 'section' as const, s })), ...topic.drills.map((d) => ({ kind: 'drill' as const, d }))];
  // A lesson and a drill may share a name (e.g. "march"), so the step id includes its kind.
  const rawId = (it: ItemRef) => (it.kind === 'section' ? it.s.id : it.d.id);
  const idOf = (it: ItemRef) => `${it.kind}:${rawId(it)}`;
  const fromUrl = item ? items.find((i) => idOf(i) === item || rawId(i) === item) : undefined;
  const firstOpen = items.find((it) => (it.kind === 'section' ? !progress?.sections.includes(it.s.id) : !progress?.drills[it.d.id]?.clean));
  // Without a step in the address, carry on from the step you were on last time.
  const [cur, setCur] = useState<string>(() => {
    const saved = readResume<string>(`eg|${topic.id}`, 30 * 86400000);
    const savedItem = saved ? items.find((i) => idOf(i) === saved) : undefined;
    return idOf(fromUrl ?? savedItem ?? firstOpen ?? items[0]);
  });
  useEffect(() => {
    writeResume(`eg|${topic.id}`, cur);
    const it = items.find((i) => idOf(i) === cur);
    noteActivity({ kind: 'endgame', title: `Endgame: ${topic.title}`, detail: it ? (it.kind === 'section' ? it.s.title : it.d.title) : undefined, href: `#/endgames/${topic.id}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, topic.id]);
  const idx = items.findIndex((i) => idOf(i) === cur);
  const current = items[idx];
  const st = topicStatus(topic, progress);
  const goNext = () => {
    const n = items[idx + 1];
    if (n) setCur(idOf(n));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const nextTopic = TOPICS[TOPICS.findIndex((t) => t.id === topic.id) + 1];

  return (
    <div className="page eg-topic">
      <SessionBar
        title={topic.title}
        detail={`Step ${idx + 1} of ${items.length} · ${st.done}/${st.total} done`}
        progress={st.done / st.total}
        endHref="#/endgames"
      />

      <div className="board-layout eg-layout">
        <div className="board-col">
          {current?.kind === 'section' && (
            <SectionPlayer key={current.s.id} topic={topic} section={current.s} done={!!progress?.sections.includes(current.s.id)} onNext={idx < items.length - 1 ? goNext : undefined} />
          )}
          {current?.kind === 'drill' && <DrillPlayer key={current.d.id} topicId={topic.id} drill={current.d} onNext={idx < items.length - 1 ? goNext : undefined} />}
        </div>

        <div className="side-col">
          <div className="card tight eg-head">
            <div className="eg-card-top">
              <span className="eg-cat">
                <Icon name={CAT_ICON[topic.category]} size={13} /> {CATEGORY_LABEL[topic.category]}
              </span>
              <span className={`eg-level l${topic.level}`}>{LEVEL_LABEL[topic.level]}</span>
              <span className="xsmall muted">Stage {topic.stage}</span>
            </div>
            <h1 className="eg-title">{topic.title}</h1>
            <p className="small">{topic.summary}</p>
            <div className="eg-progress-line">
              <div className="eg-bar">
                <i style={{ transform: `scaleX(${st.total ? st.done / st.total : 0})` }} />
              </div>
              <span className="xsmall muted nowrap">{st.mastered ? 'Mastered' : `${st.done}/${st.total}`}</span>
            </div>
          </div>

          <div className="card tight">
            <h3 className="h4">Steps</h3>
            <ol className="eg-steps">
              {items.map((it, i) => {
                const id = idOf(it);
                const raw = rawId(it);
                const done = it.kind === 'section' ? progress?.sections.includes(raw) : progress?.drills[raw]?.clean;
                const partly = it.kind === 'drill' && progress?.drills[raw]?.solved && !done;
                return (
                  <li key={id}>
                    <button className={`eg-step ${id === cur ? 'active' : ''} ${done ? 'done' : ''}`} onClick={() => setCur(id)}>
                      <span className="eg-step-mark">{done ? <Icon name="check" size={13} /> : i + 1}</span>
                      <span className="eg-step-text">
                        <span className="clamp-1">{it.kind === 'section' ? it.s.title : it.d.title}</span>
                        <span className="xsmall muted">
                          {it.kind === 'section' ? 'Guided lesson' : `Practice · ${DRILL_GOAL_TEXT[it.d.goal]}`}
                          {partly ? ' · solved with help' : ''}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {st.mastered && nextTopic && (
              <LinkButton variant="primary" size="sm" iconRight="right" href={`#/endgames/${nextTopic.id}`}>
                Next topic: {nextTopic.title}
              </LinkButton>
            )}
          </div>

          <details className="card tight eg-about" open={!st.started}>
            <summary>
              <Icon name="bulb" size={15} /> What you’ll learn
            </summary>
            <ul className="eg-learn">
              {topic.learn.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <div className="eg-when">
              <div>
                <strong className="small">When it applies</strong>
                <p className="small">{topic.when}</p>
              </div>
              {topic.whenNot && (
                <div>
                  <strong className="small">When it doesn’t</strong>
                  <p className="small">{topic.whenNot}</p>
                </div>
              )}
            </div>
            {topic.sources.length > 0 && (
              <p className="xsmall muted">
                Further reading:{' '}
                {topic.sources.map((s, i) => {
                  const src = getSource(s);
                  return src ? (
                    <span key={s}>
                      {i > 0 && ' · '}
                      <a href={src.url} target="_blank" rel="noreferrer">
                        {src.title}
                      </a>
                    </span>
                  ) : null;
                })}
              </p>
            )}
          </details>
        </div>
      </div>
    </div>
  );
}

const DRILL_GOAL_TEXT: Record<EgDrill['goal'], string> = {
  mate: 'give mate',
  promote: 'promote',
  win: 'win the material',
  hold: 'hold the draw',
};

/* =====================================================================
   Shared bits
   ===================================================================== */

function arrow(fen: string, san: string, brush = 'paleBlue'): DrawShape[] {
  try {
    const m = new Chess(fen).move(san);
    return [{ orig: m.from as Key, dest: m.to as Key, brush }];
  } catch {
    return [];
  }
}

const verdictWord = (o: 'win' | 'draw' | 'loss' | 'unknown', side: Side) =>
  o === 'win' ? `${sideName(side)} wins` : o === 'loss' ? `${sideName(side === 'w' ? 'b' : 'w')} wins` : o === 'draw' ? 'Draw' : 'Unknown';

function mateText(dtm: number | null | undefined) {
  if (dtm == null || dtm === 0) return '';
  return ` · mate in ${Math.ceil(Math.abs(dtm) / 2)}`;
}

/* =====================================================================
   Guided section
   ===================================================================== */

function SectionPlayer({ topic, section, done, onNext }: { topic: EgTopic; section: EgSection; done: boolean; onNext?: () => void }) {
  const learner: Side = section.learner ?? turnOf(section.fen);
  // positions after each step
  const line = useMemo(() => {
    const c = new Chess(section.fen);
    const fens = [c.fen()];
    const moves: { from: string; to: string }[] = [];
    for (const s of section.steps) {
      const m = c.move(s.san);
      fens.push(c.fen());
      moves.push({ from: m.from, to: m.to });
    }
    return { fens, moves };
  }, [section]);
  const [ply, setPly] = useState(0);
  const [guided, setGuided] = useState(!done);
  const [hinted, setHinted] = useState(false);
  const [wrong, setWrong] = useState(0);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const [flash, setFlash] = useState<Record<string, string>>({});
  const finished = ply >= section.steps.length;
  const fen = line.fens[ply];
  const step = section.steps[ply];
  const myTurn = !finished && turnOf(fen) === learner;
  const busy = useRef(false);

  // play the other side's moves automatically
  useEffect(() => {
    if (finished || myTurn) return;
    const t = setTimeout(() => setPly((p) => p + 1), (ply === 0 ? 900 : 800) * replyFactor());
    return () => clearTimeout(t);
  }, [ply, finished, myTurn]);

  useEffect(() => {
    if (finished) markEgSection(topic.id, section.id);
    if (finished && ply > 0) playSound('complete');
  }, [finished, topic.id, section.id]);

  const restart = () => {
    setPly(0);
    setMsg(null);
    setWrong(0);
    setHinted(false);
  };

  const onMove = (from: string, to: string) => {
    if (!myTurn || busy.current) return false;
    const r = tryMove(fen, from, to);
    if (!r) return false;
    if (r.san === step.san) {
      playSound('correct');
      setMsg({ tone: 'good', text: step.text ?? 'Correct.' });
      setPly(ply + 1);
      setHinted(false);
      setWrong(0);
      return true;
    }
    if (step.also?.includes(r.san)) {
      setMsg({ tone: 'good', text: `${r.san} works just as well. We’ll continue with ${step.san}${step.text ? ': ' + step.text : '.'}` });
      setPly(ply + 1);
      setHinted(false);
      setWrong(0);
      return false;
    }
    // a different move: explain why it isn't the one
    setWrong((w) => w + 1);
    setFlash({ [to]: 'hl-bad' });
    playSound('wrong');
    setTimeout(() => setFlash({}), 700);
    const custom = step.wrong?.[r.san];
    if (custom) {
      setMsg({ tone: 'bad', text: custom.startsWith(r.san) ? custom : `${r.san}? ${custom}` });
      return false;
    }
    if (!tbCovers(r.fen)) {
      setMsg({ tone: 'bad', text: `${r.san} isn’t the move we’re looking for here. ${step.hint ?? 'Try again.'}` });
      return false;
    }
    busy.current = true;
    setMsg({ tone: 'info', text: `Checking ${r.san} in the tablebase…` });
    probe(r.fen)
      .then((res) => {
        const o = outcome(res.category);
        const mine = o === 'win' ? 'loss' : o === 'loss' ? 'win' : o;
        const keeps = section.goal === 'win' ? mine === 'win' : mine !== 'loss';
        if (res.checkmate) setMsg({ tone: 'good', text: `${r.san} is mate – but let’s follow the lesson’s method: ${step.hint ?? 'find the main move.'}` });
        else if (keeps)
          setMsg({
            tone: 'info',
            text: `${r.san} also keeps the ${section.goal === 'win' ? 'win' : 'draw'}, but it isn’t the plan this lesson teaches. ${step.hint ?? 'Look for the main idea.'}`,
          });
        else
          setMsg({
            tone: 'bad',
            text: `${r.san}? That throws it away – with best play the position is now ${mine === 'draw' ? 'a draw' : 'lost'}. ${step.hint ?? 'Try again.'}`,
          });
      })
      .catch(() => setMsg({ tone: 'bad', text: `${r.san} isn’t the move here. ${step.hint ?? 'Try again.'}` }))
      .finally(() => {
        busy.current = false;
      });
    return false;
  };

  // what to show
  const lastStep = ply > 0 ? section.steps[ply - 1] : undefined;
  const showGuide = myTurn && (guided || hinted || wrong >= 2);
  const shapes: DrawShape[] = [
    ...(finished ? parseShapes(section.outroShapes ?? lastStep?.shapes) : ply === 0 ? parseShapes(section.shapes) : parseShapes(lastStep?.shapes)),
    ...(showGuide ? arrow(fen, step.san) : []),
  ];
  const last = ply > 0 ? line.moves[ply - 1] : undefined;
  const opp: Side = learner === 'w' ? 'b' : 'w';

  return (
    <>
      <Board
        fen={fen}
        orientation={learner}
        movable={myTurn ? learner : null}
        onMove={onMove}
        lastMove={last ? [last.from, last.to] : undefined}
        shapes={shapes}
        highlights={flash}
        evalBar={false}
      />
      <div className="card tight eg-panel">
        <div className="eg-panel-head">
          <div>
            <div className="kicker">
              Lesson · you play {sideName(learner)} · goal: {section.goal === 'win' ? 'win' : 'draw'}
            </div>
            <h2 className="h3 no-margin">{section.title}</h2>
          </div>
          <label className="toggle" title="Show an arrow for every move you’re learning">
            <input type="checkbox" checked={guided} onChange={(e) => setGuided(e.target.checked)} />
            <span>Arrows</span>
          </label>
        </div>

        {ply === 0 && <p className="eg-text">{section.intro}</p>}
        {ply > 0 && lastStep?.text && !(msg && msg.tone === 'good' && turnOf(line.fens[ply - 1]) === learner) && (
          <p className="eg-text">
            <strong className="mono">{lastStep.san}</strong> {lastStep.text}
          </p>
        )}
        {msg && <div className={`eg-msg ${msg.tone}`}>{msg.text}</div>}

        {myTurn && (
          <div className="eg-prompt">
            <strong>Your move.</strong> {guided || hinted || wrong >= 2 ? step.hint ?? `Play ${step.san}.` : step.hint ? 'What would you play?' : 'Find the best move.'}
            {!guided && !hinted && wrong < 2 && (
              <button className="linkish small" onClick={() => setHinted(true)}>
                Show a hint
              </button>
            )}
          </div>
        )}
        {!finished && !myTurn && ply > 0 && <div className="muted small">{sideName(opp)} is thinking…</div>}

        {finished && (
          <div className="eg-done">
            {section.outro && <p className="eg-text">{section.outro}</p>}
            <div className="btn-row">
              {onNext && (
                <Button variant="primary" iconRight="right" onClick={onNext}>
                  Next step
                </Button>
              )}
              <Button variant="ghost" icon="retry" onClick={restart}>
                Replay
              </Button>
            </div>
          </div>
        )}
        <div className="eg-moves mono small">
          {section.steps.slice(0, ply).map((s, i) => {
            const mover = turnOf(line.fens[i]);
            const num = new Chess(line.fens[i]).moveNumber();
            return (
              <span key={i}>
                {(mover === 'w' || i === 0) && <span className="muted">{num}{mover === 'w' ? '.' : '…'}</span>}
                {s.san}{' '}
              </span>
            );
          })}
        </div>
      </div>
    </>
  );
}

/* =====================================================================
   Practice against the tablebase
   ===================================================================== */

type DrillState = 'loading' | 'play' | 'thinking' | 'mistake' | 'won' | 'lost' | 'error';

export function DrillPlayer({ topicId, drill, onNext, compact }: { topicId: string; drill: EgDrill; onNext?: () => void; compact?: boolean }) {
  const learner: Side = turnOf(drill.fen);
  const [hist, setHist] = useState<{ fen: string; last?: [string, string]; san?: string }[]>([{ fen: drill.fen }]);
  const [state, setState] = useState<DrillState>('loading');
  const [info, setInfo] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const [tb, setTb] = useState<TbResult | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  const [hintArrow, setHintArrow] = useState<DrawShape[]>([]);
  const [showHint, setShowHint] = useState(false);
  const recorded = useRef(false);
  const cur = hist[hist.length - 1];
  const myMoves = Math.floor((hist.length - 1 + (learner === turnOf(drill.fen) ? 1 : 0)) / 2);
  const need = drill.goal === 'hold' ? 'draw' : 'win';
  const limit = drill.moves ?? (drill.goal === 'hold' ? 10 : 50);

  const finish = (won: boolean, text: string) => {
    playSound(won ? 'solved' : 'failed');
    setState(won ? 'won' : 'lost');
    setInfo({ tone: won ? 'good' : 'bad', text });
    if (!recorded.current) {
      recorded.current = true;
      recordEgDrill(topicId, drill.id, { solved: won, clean: won && mistakes === 0 && hints === 0 });
    }
  };

  // initial verdict
  useEffect(() => {
    probe(drill.fen)
      .then((r) => {
        setTb(r);
        setState('play');
      })
      .catch(() => setState('error'));
  }, [drill.fen]);

  const reset = () => {
    setHist([{ fen: drill.fen }]);
    setMistakes(0);
    setHints(0);
    setHintArrow([]);
    setShowHint(false);
    setInfo(null);
    recorded.current = false;
    setState('loading');
    probe(drill.fen)
      .then((r) => {
        setTb(r);
        setState('play');
      })
      .catch(() => setState('error'));
  };

  const opponentReply = (fen: string, res: TbResult, h: typeof hist) => {
    const m = res.moves[0];
    if (!m) return;
    setState('thinking');
    setTimeout(() => {
      const c = new Chess(fen);
      const mv = c.move(m.san);
      const nh = [...h, { fen: c.fen(), last: [mv.from, mv.to] as [string, string], san: mv.san }];
      setHist(nh);
      if (c.isCheckmate()) return finish(false, 'Checkmated – try again.');
      if (c.isStalemate() || c.isInsufficientMaterial()) {
        if (drill.goal === 'hold') return finish(true, 'Draw reached – you held it.');
        return finish(false, 'The game is drawn.');
      }
      probe(c.fen())
        .then((r) => {
          setTb(r);
          setState('play');
        })
        .catch(() => setState('error'));
    }, 450);
  };

  const onMove = (from: string, to: string) => {
    if (state !== 'play') return false;
    const r = tryMove(cur.fen, from, to);
    if (!r) return false;
    const c = new Chess(cur.fen);
    const mv = c.move(r.san);
    const nh = [...hist, { fen: c.fen(), last: [mv.from, mv.to] as [string, string], san: mv.san }];
    setHist(nh);
    setHintArrow([]);
    setShowHint(false);
    const movesMade = myMoves + 1;
    if (c.isCheckmate()) {
      finish(true, drill.goal === 'mate' ? `Checkmate in ${movesMade} moves – well done!` : 'Checkmate!');
      return true;
    }
    if (c.isStalemate()) {
      if (drill.goal === 'hold') finish(true, 'Stalemate – a draw. You held it.');
      else {
        setMistakes((x) => x + 1);
        setState('mistake');
        setInfo({ tone: 'bad', text: 'Stalemate! The opponent has no legal move, so the game is a draw. Take the move back and leave the king a square.' });
      }
      return true;
    }
    setState('thinking');
    probe(c.fen())
      .then((res) => {
        setTb(res);
        const mine = outcome(res.category) === 'win' ? 'loss' : outcome(res.category) === 'loss' ? 'win' : outcome(res.category);
        const ok = need === 'win' ? mine === 'win' : mine !== 'loss';
        if (!ok) {
          setMistakes((x) => x + 1);
          setState('mistake');
          setInfo({
            tone: 'bad',
            text: `${mv.san}? That ${need === 'win' ? 'lets the win slip' : 'loses'} – with best play the position is now ${mine === 'draw' ? 'a draw' : 'lost'}. Take it back and try another move.`,
          });
          return;
        }
        // goal reached?
        if (drill.goal === 'promote' && mv.promotion) return finish(true, 'Promoted – and the position is still winning.');
        if (drill.goal === 'win') {
          const left = c.fen().split(' ')[0].replace(/[^a-z]/gi, '');
          const theirs = learner === 'w' ? left.replace(/[^a-z]/g, '') : left.replace(/[^A-Z]/g, '');
          if (theirs.length === 1) return finish(true, 'Only the bare king is left – a technical win.');
        }
        if (drill.goal === 'hold' && (movesMade >= limit || c.isInsufficientMaterial())) return finish(true, `You held the draw for ${movesMade} moves.`);
        if (drill.goal !== 'hold' && movesMade >= limit) return finish(false, `Still winning, but you used ${movesMade} moves – try to be more direct.`);
        setInfo({
          tone: 'good',
          text: need === 'win' ? `Still winning${drill.goal === 'mate' ? mateText(res.dtm) : ''}.` : `Still a draw – ${drill.goal === 'hold' ? `${limit - movesMade} more move${limit - movesMade === 1 ? '' : 's'} to hold` : 'keep going'}.`,
        });
        opponentReply(c.fen(), res, nh);
      })
      .catch(() => setState('error'));
    return true;
  };

  const takeBack = () => {
    // undo the learner's bad move (and nothing else: the opponent hasn't replied)
    const nh = hist.slice(0, -1);
    setHist(nh);
    setInfo(null);
    setState('loading');
    probe(nh[nh.length - 1].fen)
      .then((r) => {
        setTb(r);
        setState('play');
      })
      .catch(() => setState('error'));
  };

  const hint = () => {
    if (!tb) return;
    const good = tb.moves.filter((m) => {
      const o = moverOutcome(m);
      return need === 'win' ? o === 'win' : o !== 'loss';
    });
    const m = good[0];
    if (!m) return;
    setHints((h) => h + 1);
    setShowHint(true);
    setHintArrow(arrow(cur.fen, m.san));
  };

  const shapes = [...(state === 'play' && !showHint && hist.length === 1 ? parseShapes(drill.hintShapes && hints ? drill.hintShapes : undefined) : []), ...hintArrow];
  const verdict = tb ? outcome(tb.category) : 'unknown';
  const sideToMove = turnOf(cur.fen);

  return (
    <>
      <Board
        fen={cur.fen}
        orientation={learner}
        movable={state === 'play' && sideToMove === learner ? learner : null}
        onMove={onMove}
        lastMove={cur.last}
        shapes={shapes}
        evalBar={false}
      />
      <div className="card tight eg-panel">
        <div className="eg-panel-head">
          <div>
            <div className="kicker">
              Practice · you play {sideName(learner)} · {DRILL_GOAL_TEXT[drill.goal]}
              {drill.goal === 'hold' ? ` for ${limit} moves` : ''}
            </div>
            <h2 className="h3 no-margin">{drill.title}</h2>
          </div>
          <SideBadge side={learner} />
        </div>
        {hist.length === 1 && state !== 'won' && <p className="eg-text">{drill.prompt}</p>}
        {state === 'loading' && <div className="muted small">Asking the tablebase…</div>}
        {state === 'error' && (
          <div className="eg-msg bad">
            Couldn’t reach the Lichess tablebase, which plays the defence here. Check your connection.{' '}
            <button className="linkish" onClick={reset}>
              Try again
            </button>
          </div>
        )}
        {info && <div className={`eg-msg ${info.tone}`}>{info.text}</div>}
        {state === 'thinking' && <div className="muted small">Opponent is thinking (perfect defence)…</div>}
        {tb && state !== 'won' && state !== 'error' && (
          <div className="eg-verdict xsmall muted">
            Tablebase: {verdictWord(verdict === 'unknown' ? 'unknown' : verdict, sideToMove)}
            {drill.goal === 'mate' && (verdict === 'win' || verdict === 'loss') ? mateText(tb.dtm) : ''} · move {myMoves + (sideToMove === learner ? 1 : 0)}
            {drill.goal !== 'hold' ? ` of ${limit}` : ` / ${limit}`}
          </div>
        )}
        <div className="btn-row">
          {state === 'mistake' && (
            <Button variant="primary" icon="retry" onClick={takeBack}>
              Take back
            </Button>
          )}
          {state === 'play' && (
            <Button variant="ghost" size="sm" icon="bulb" onClick={hint}>
              Hint {hints > 0 ? `(${hints})` : ''}
            </Button>
          )}
          {(state === 'won' || state === 'lost') && (
            <>
              {state === 'won' && onNext && (
                <Button variant="primary" iconRight="right" onClick={onNext}>
                  {compact ? 'Next drill' : 'Next step'}
                </Button>
              )}
              <Button variant={state === 'lost' ? 'primary' : 'ghost'} icon="retry" onClick={reset}>
                Try again
              </Button>
              {state === 'lost' && onNext && (
                <Button variant="ghost" onClick={onNext}>
                  Skip
                </Button>
              )}
            </>
          )}
          {state !== 'won' && state !== 'lost' && hist.length > 1 && (
            <Button variant="ghost" size="sm" onClick={reset}>
              Restart
            </Button>
          )}
        </div>
        {state === 'won' && (
          <p className="xsmall muted">
            {mistakes === 0 && hints === 0 ? 'Clean solve – counts towards mastering this topic.' : `Solved with ${mistakes} mistake${mistakes === 1 ? '' : 's'} and ${hints} hint${hints === 1 ? '' : 's'}. Solve it cleanly to master it.`}
          </p>
        )}
        {drill.hint && state === 'play' && hints > 0 && <p className="small muted">{drill.hint}</p>}
        <div className="eg-moves mono small">
          {hist.slice(1).map((h, i) => (
            <span key={i}>{h.san} </span>
          ))}
        </div>
      </div>
    </>
  );
}

/* =====================================================================
   Mixed practice
   ===================================================================== */

function PracticePage() {
  // Phones: the trainer gets the whole screen (the bar above has End).
  useFocusMode(true);
  const progress = useStore((s) => s.endgames);
  const [queue] = useState(() => {
    const pool: { t: EgTopic; d: EgDrill; w: number }[] = [];
    for (const t of TOPICS) {
      const st = topicStatus(t, progress[t.id]);
      if (!st.started) continue;
      for (const d of t.drills) {
        const p = progress[t.id]?.drills[d.id];
        pool.push({ t, d, w: (p?.clean ? 0 : 2) + Math.random() * 1.5 });
      }
    }
    return pool.sort((a, b) => b.w - a.w).slice(0, 6);
  });
  const [i, setI] = useState(0);
  if (!queue.length)
    return (
      <div className="page narrow">
        <EmptyState icon="target" title="Nothing to practise yet" action={<LinkButton href="#/endgames">Pick a topic</LinkButton>}>
          Mixed practice picks drills from topics you’ve started. Begin with a topic from the Foundations stage.
        </EmptyState>
      </div>
    );
  if (i >= queue.length)
    return (
      <div className="page narrow">
        <EmptyState icon="check" title="Practice set complete" action={<LinkButton href="#/endgames">Back to endgames</LinkButton>}>
          You worked through {queue.length} positions. Drills you haven’t solved cleanly yet come up first next time.
        </EmptyState>
      </div>
    );
  const cur = queue[i];
  return (
    <div className="page eg-topic">
      <SessionBar title="Mixed endgame practice" detail={`Position ${i + 1} of ${queue.length}`} progress={i / queue.length} endHref="#/endgames" />
      <div className="board-layout eg-layout">
        <div className="board-col">
          <DrillPlayer key={cur.t.id + cur.d.id} topicId={cur.t.id} drill={cur.d} onNext={() => setI(i + 1)} compact />
        </div>
        <div className="side-col">
          <div className="card tight">
            <div className="kicker">
              Drill {i + 1} of {queue.length}
            </div>
            <h2 className="h3">{cur.t.title}</h2>
            <p className="small muted">{cur.t.summary}</p>
            <div className="row-gap">
              <Tag tone="muted">{CATEGORY_LABEL[cur.t.category]}</Tag>
              <LinkButton size="sm" variant="ghost" href={`#/endgames/${cur.t.id}`}>
                Review the lesson
              </LinkButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
