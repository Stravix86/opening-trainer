import { OPENINGS, getOpening } from '../data/openings';
import { getLesson } from '../data/lessons';
import { Board } from '../components/Board';
import { Icon, LinkButton, SideBadge, Tag } from '../components/ui';
import { fenAfter } from '../lib/chess';
import { allLines, isDue, mastery, trainKey, useStore } from '../lib/store';
import { href } from '../lib/router';

const STEPS = [
  { n: 1, icon: 'book', title: 'Find an opening', text: 'Browse the library and compare variations by theory load, difficulty and real results.', to: '#/library' },
  { n: 2, icon: 'bulb', title: 'Learn it', text: 'Guided lessons on the board, with arrows and short explanations of the ideas.', to: '#/library' },
  { n: 3, icon: 'tree', title: 'Build your repertoire', text: 'Add lines from lessons or play your own moves with master statistics alongside.', to: '#/repertoire' },
  { n: 4, icon: 'target', title: 'Train it', text: 'Recall your moves from memory. Mistakes come back sooner; known lines less often.', to: '#/train' },
];

export function HomePage() {
  const s = useStore((x) => x);

  const lastLesson = Object.entries(s.lessons)
    .filter(([, v]) => v.lastChapter)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)[0];
  const lastOpening = lastLesson && getOpening(lastLesson[0]);
  const lastChapter = lastOpening && getLesson(lastOpening.id)?.chapters.find((c) => c.id === lastLesson![1].lastChapter);

  const repStats = s.repertoires.map((r) => {
    const lines = allLines(r.root);
    let due = 0,
      known = 0;
    for (const l of lines) {
      const p = s.training[trainKey(r.id, l)];
      if (isDue(p)) due++;
      if (mastery(p) === 'known') known++;
    }
    return { r, lines: lines.length, due, known };
  });
  const totalDue = repStats.reduce((a, b) => a + b.due, 0);

  const featured = ['caro-kann', 'italian', 'london'].map((id) => getOpening(id)!);

  return (
    <div className="page">
      <section className="hero">
        <div className="hero-text">
          <h1>Learn chess openings you’ll actually remember.</h1>
          <p className="lead">
            Pick an opening, learn the ideas behind it in a guided lesson, add the lines to your repertoire, then practise
            until you can play them from memory.
          </p>
          <div className="hero-cta">
            <LinkButton href="#/library" variant="primary" size="lg" icon="book">
              Browse openings
            </LinkButton>
            <LinkButton href="#/train" size="lg" icon="target">
              {totalDue > 0 ? `Train ${totalDue} due line${totalDue > 1 ? 's' : ''}` : 'Train your repertoire'}
            </LinkButton>
          </div>
        </div>
        <div className="hero-board" aria-hidden>
          <Board preview fen={fenAfter('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5'.split(' '))} orientation="w" shapes={[{ orig: 'f5', dest: 'e4', brush: 'red' }, { orig: 'c6', dest: 'd5', brush: 'green' }]} lastMove={['c8', 'f5']} />
        </div>
      </section>

      {(lastChapter || s.repertoires.length > 0) && (
        <section className="section">
          <h2>Pick up where you left off</h2>
          <div className="grid cols-3">
            {lastChapter && lastOpening && (
              <a className="card card-link" href={href(`/lesson/${lastOpening.id}`, { chapter: lastChapter.id })}>
                <div className="card-kicker">
                  <Icon name="bulb" size={15} /> Continue lesson
                </div>
                <div className="card-title">{lastOpening.name}</div>
                <div className="muted">{lastChapter.title}</div>
              </a>
            )}
            {repStats.slice(0, lastChapter ? 2 : 3).map(({ r, lines, due, known }) => (
              <a key={r.id} className="card card-link" href={href('/train', { rep: r.id })}>
                <div className="card-kicker">
                  <Icon name="target" size={15} /> {due > 0 ? `${due} line${due > 1 ? 's' : ''} due` : 'Up to date'}
                </div>
                <div className="card-title">{r.name}</div>
                <div className="muted row-gap">
                  <SideBadge side={r.side} /> {lines} lines · {known} known well
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {!lastChapter && (
        <section className="section">
          <h2>New here? Pick one way to begin</h2>
          <div className="grid cols-3 begin-grid">
            <a className="card card-link begin" href="#/quiz">
              <span className="begin-icon"><Icon name="spark" size={20} /></span>
              <span>
                <span className="card-title">Not sure what to play?</span>
                <span className="muted block">Answer 11 quick questions and get openings that suit you.</span>
              </span>
            </a>
            <a className="card card-link begin" href="#/opening/italian">
              <span className="begin-icon"><Icon name="book" size={20} /></span>
              <span>
                <span className="card-title">Learn your first opening</span>
                <span className="muted block">The Italian Game is a classic first opening for White, taught in 4 short chapters.</span>
              </span>
            </a>
            <a className="card card-link begin" href="#/endgames">
              <span className="begin-icon"><Icon name="flag" size={20} /></span>
              <span>
                <span className="card-title">Master the basics</span>
                <span className="muted block">Learn to checkmate with a queen or rook and win with a single pawn.</span>
              </span>
            </a>
          </div>
        </section>
      )}

      <section className="section">
        <h2>How it works</h2>
        <div className="grid cols-4 steps">
          {STEPS.map((st) => (
            <a key={st.n} className="card card-link step" href={st.to}>
              <div className="step-num">{st.n}</div>
              <div className="step-icon">
                <Icon name={st.icon} size={20} />
              </div>
              <div className="card-title">{st.title}</div>
              <p className="muted">{st.text}</p>
            </a>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Good places to start</h2>
          <a href="#/library" className="link">
            All {OPENINGS.length} openings <Icon name="right" size={15} />
          </a>
        </div>
        <div className="grid cols-3">
          {featured.map((o) => (
            <a key={o.id} className="card card-link opening-mini" href={`#/opening/${o.id}`}>
              <div className="row-gap">
                <SideBadge side={o.side} />
                <Tag tone="muted">{o.level}</Tag>
              </div>
              <div className="card-title">{o.name}</div>
              <p className="muted clamp-3">{o.summary}</p>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
