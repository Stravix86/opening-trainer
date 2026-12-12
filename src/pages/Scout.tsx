import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Chess } from 'chess.js';
import { Board } from '../components/Board';
import { MoveStrip } from '../components/BoardTop';
import { AddToRepertoireDialog } from '../components/AddToRepertoire';
import { Button, Icon, LinkButton, Spinner } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares, sideName, type Side } from '../lib/chess';
import { findLeaks, loadGames, playerPositions, type Game, type Leak, type Site } from '../lib/games';
import { href, movesParam, navigate, replaceQuery, useRoute } from '../lib/router';
import { useStore } from '../lib/store';
import {
  FORM_LABEL,
  SCOUT_GAMES,
  facts as getFacts,
  families,
  forgetScout,
  formOf,
  gamePlan,
  moveIndex,
  movesAt,
  newLately,
  oftenWord,
  otherSide,
  prepCheck,
  recentScouts,
  rememberScout,
  trapReport,
  type Fact,
  type FactTone,
  type MoveIndex,
  type PlanStep,
} from '../lib/scout';

const SITE_LABEL: Record<Site, string> = { lichess: 'Lichess', chesscom: 'Chess.com' };
const SPEED_LABEL: Record<string, string> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical', correspondence: 'Daily', daily: 'Daily' };

export function ScoutPage({ site, user }: { site?: string; user?: string }) {
  if ((site === 'lichess' || site === 'chesscom') && user) return <Report key={`${site}:${user}`} site={site} user={decodeURIComponent(user)} />;
  return <Search />;
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

function Search() {
  const [recent, setRecent] = useState(recentScouts);
  const [site, setSite] = useState<Site>(recent[0]?.site ?? 'lichess');
  const [name, setName] = useState('');
  const [me, setMe] = useState<Side>('w');
  const go = (s: Site, u: string, as: Side = me) => navigate(href(`/scout/${s}/${encodeURIComponent(u.trim())}`, { as }));

  return (
    <div className="page narrow scout-search">
      <div className="card sc-hero">
        <span className="sc-hero-ic" aria-hidden>
          <Icon name="eye" size={30} />
        </span>
        <h1>Opponent Scout</h1>
        <p className="sc-hero-lead">See how your next opponent plays before you sit down – and get a simple plan to beat them.</p>
        <form
          className="sc-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) go(site, name);
          }}
        >
          <div className="seg sc-sites" role="radiogroup" aria-label="Site">
            {(['lichess', 'chesscom'] as Site[]).map((s) => (
              <button type="button" key={s} role="radio" aria-checked={site === s} className={site === s ? 'active' : ''} onClick={() => setSite(s)}>
                {SITE_LABEL[s]}
              </button>
            ))}
          </div>
          <input
            className="input sc-input"
            placeholder="Their username"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Their username"
          />
          <div className="sc-as">
            <span>You’ll play</span>
            <div className="seg" role="radiogroup" aria-label="Your colour">
              {(['w', 'b'] as Side[]).map((s) => (
                <button type="button" key={s} role="radio" aria-checked={me === s} className={me === s ? 'active' : ''} onClick={() => setMe(s)}>
                  {sideName(s)}
                </button>
              ))}
            </div>
          </div>
          <Button variant="primary" type="submit" icon="search" disabled={!name.trim()}>
            Scout them
          </Button>
        </form>
      </div>

      {recent.length > 0 && (
        <div className="sc-recent">
          <span className="muted small">Scouted before</span>
          <div className="sc-recent-list">
            {recent.map((r) => (
              <span key={`${r.site}:${r.user}`} className="sc-recent-chip">
                <button onClick={() => go(r.site, r.user)}>
                  <span className="sc-avatar sm" aria-hidden>
                    {r.user[0]?.toUpperCase()}
                  </span>
                  {r.user}
                  <span className="muted small">{SITE_LABEL[r.site]}</span>
                </button>
                <button
                  className="sc-x"
                  aria-label={`Remove ${r.user}`}
                  onClick={() => {
                    forgetScout(r.site, r.user);
                    setRecent(recentScouts());
                  }}
                >
                  <Icon name="x" size={13} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="sc-features">
        {[
          ['target', 'A game plan', 'What to play, what to expect and what to avoid.'],
          ['tree', 'Their openings', 'Every move they play, on a board you can click through.'],
          ['bulb', 'Traps', 'The traps they fall for, and the ones they set.'],
          ['clock', 'Habits', 'When they play their best and worst, and how they lose.'],
          ['play', 'Sparring', 'Play a bot that plays their openings.'],
          ['layers', 'Your prep', 'Where their moves leave your repertoire.'],
        ].map(([icon, t, d]) => (
          <div key={t} className="sc-feature">
            <span className="sc-ic" aria-hidden>
              <Icon name={icon} size={17} />
            </span>
            <span>
              <strong>{t}</strong>
              <span className="muted small block">{d}</span>
            </span>
          </div>
        ))}
      </div>
      <p className="muted small sc-note">Uses their public games – nobody is notified and you don’t need to sign in.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Report                                                              */
/* ------------------------------------------------------------------ */

type Load = { status: 'loading'; n: number } | { status: 'error'; error: string } | { status: 'ok'; games: Game[] };

function Report({ site, user }: { site: Site; user: string }) {
  const route = useRoute();
  const me: Side = route.query.get('as') === 'b' ? 'b' : 'w';
  const them = otherSide(me);
  const tc = route.query.get('tc') ?? '';
  const reps = useStore((s) => s.repertoires);
  const [load, setLoad] = useState<Load>({ status: 'loading', n: 0 });
  const [run, setRun] = useState(0);
  const [path, setPath] = useState<string[]>([]);
  const treeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoad({ status: 'loading', n: 0 });
    loadGames(site, user, SCOUT_GAMES, (n) => setLoad({ status: 'loading', n }), ctrl.signal, run > 0)
      .then((games) => {
        if (ctrl.signal.aborted) return;
        if (!games.length) setLoad({ status: 'error', error: `${user} has no standard games we can read.` });
        else {
          rememberScout(site, user);
          setLoad({ status: 'ok', games });
        }
      })
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setLoad({ status: 'error', error: e instanceof Error ? e.message : String(e) });
      });
    return () => ctrl.abort();
  }, [site, user, run]);

  const all = load.status === 'ok' ? load.games : [];
  const speeds = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of all) m.set(g.speed, (m.get(g.speed) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [all]);
  const games = useMemo(() => (tc ? all.filter((g) => g.speed === tc) : all), [all, tc]);
  const idx = useMemo(() => moveIndex(games, them), [games, them]);
  const traps = useMemo(() => trapReport(games), [games]);
  const plan = useMemo(() => gamePlan(games, me, traps, idx), [games, me, traps, idx]);
  const facts = useMemo(() => getFacts(games), [games]);
  const fams = useMemo(() => families(games, them), [games, them]);
  const fresh = useMemo(() => newLately(games), [games]);
  const prep = useMemo(() => prepCheck(reps, me, idx), [reps, me, idx]);
  const asThem = games.filter((g) => g.color === them).length;

  // The tree starts at the start of the game whenever the colour or games change.
  useEffect(() => setPath([]), [me, tc]);

  const show = (line: string[]) => {
    setPath(line);
    treeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const latest = [...games].sort((a, b) => b.at - a.at);
  const main = speeds[0]?.[0];
  const rating = all.filter((g) => g.speed === (tc || main)).sort((a, b) => b.at - a.at)[0]?.rating;
  const title = all.find((g) => g.title)?.title;

  return (
    <div className="page scout-page">
      <div className="card sc-head">
        <a className="sc-back" href="#/scout">
          <Icon name="left" size={16} /> New scout
        </a>
        <div className="sc-who">
          <span className="sc-avatar" aria-hidden>
            {user[0]?.toUpperCase()}
          </span>
          <div className="grow">
            <h1 className="sc-name">
              {title && <span className="title-badge">{title}</span>}
              {user}
            </h1>
            <span className="muted small">
              {SITE_LABEL[site]}
              {load.status === 'ok' && (
                <>
                  {rating ? ` · ${SPEED_LABEL[tc || main] ?? ''} ${rating}` : ''}
                </>
              )}
            </span>
          </div>
          <a
            className="icon-btn"
            href={site === 'lichess' ? `https://lichess.org/@/${encodeURIComponent(user)}` : `https://www.chess.com/member/${encodeURIComponent(user)}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`${user} on ${SITE_LABEL[site]}`}
          >
            <Icon name="external" size={17} />
          </a>
        </div>
        <div className="sc-controls">
          <div className="sc-as">
            <span>You’ll have</span>
            <div className="seg" role="radiogroup" aria-label="Your colour">
              {(['w', 'b'] as Side[]).map((s) => (
                <button key={s} role="radio" aria-checked={me === s} className={me === s ? 'active' : ''} onClick={() => replaceQuery({ as: s })}>
                  {sideName(s)}
                </button>
              ))}
            </div>
          </div>
          {speeds.length > 1 && (
            <div className="sc-chips" role="radiogroup" aria-label="Time control">
              {[['', 'All games'] as [string, string], ...speeds.filter(([, n]) => n >= 5).map(([s]) => [s, SPEED_LABEL[s] ?? s] as [string, string])].map(([v, l]) => (
                <button key={v} role="radio" aria-checked={tc === v} className={`sc-chip ${tc === v ? 'active' : ''}`} onClick={() => replaceQuery({ tc: v || undefined })}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {load.status === 'loading' && (
        <div className="card sc-loading">
          <Spinner />
          <div>
            <strong>Reading {user}’s games…</strong>
            <span className="muted small block">{load.n ? `${load.n} so far` : `Asking ${SITE_LABEL[site]}`}</span>
          </div>
        </div>
      )}
      {load.status === 'error' && (
        <div className="card sc-loading">
          <Icon name="alert" />
          <div className="grow">
            <strong>{load.error}</strong>
            <span className="muted small block">Check the spelling and the site.</span>
          </div>
          <Button size="sm" onClick={() => setRun((r) => r + 1)}>
            Try again
          </Button>
        </div>
      )}

      {load.status === 'ok' && (
        <div className="sc-grid">
          <div className="sc-main">
            <PlanCard steps={plan} me={me} user={user} site={site} few={asThem < 5} onShow={show} />
            <FactsCard facts={facts} />
            <TrapsCard report={traps} />
            <LeaksCard games={games} them={them} user={user} onShow={show} />
            <PrepCard prep={prep} me={me} user={user} />
            <LatelyCard fresh={fresh} latest={latest} onShow={show} fams={fams} />
          </div>
          <aside className="sc-side">
            <div ref={treeRef} className="sc-anchor" />
            <TreeCard idx={idx} me={me} user={user} path={path} setPath={setPath} />
            <OpeningsCard fams={fams} them={them} user={user} onShow={show} />
          </aside>
        </div>
      )}
      {load.status === 'ok' && (
        <p className="muted small sc-note">
          From {user}’s last {all.length} games on {SITE_LABEL[site]}
          {tc ? `, ${games.length} of them ${(SPEED_LABEL[tc] ?? tc).toLowerCase()}` : ''}. Times are in your time zone.{' '}
          <button className="link-btn" onClick={() => setRun((r) => r + 1)}>
            Refresh
          </button>
        </p>
      )}
    </div>
  );
}

/* ---------------- pieces ---------------- */

function CardHead({ icon, title, sub, tone }: { icon: string; title: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="sc-card-head">
      <span className={`sc-ic ${tone ?? ''}`} aria-hidden>
        <Icon name={icon} size={17} />
      </span>
      <div>
        <h2>{title}</h2>
        {sub && <p className="muted small">{sub}</p>}
      </div>
    </div>
  );
}

const TONE_CLASS: Record<FactTone, string> = { good: 'tone-good', bad: 'tone-bad', info: 'tone-info' };

function LineChip({ line, onClick }: { line: string[]; onClick: () => void }) {
  return (
    <button className="sc-line" onClick={onClick}>
      <span className="mono">{formatLine(line.slice(0, 8), 0)}</span>
      {line.length > 8 && <span className="muted">…</span>}
      <Icon name="right" size={14} />
    </button>
  );
}

function PlanCard({ steps, me, user, site, few, onShow }: { steps: PlanStep[]; me: Side; user: string; site: Site; few: boolean; onShow: (l: string[]) => void }) {
  return (
    <section className="card sc-card sc-plan">
      <CardHead icon="target" tone="tone-accent" title="Your game plan" sub={`For a game where you have ${sideName(me)}.`} />
      {few ? (
        <p className="muted">
          {user} has hardly played {sideName(otherSide(me))} lately, so there’s little to go on. Try the other colour, or all time controls.
        </p>
      ) : steps.length === 0 ? (
        <p className="muted">Nothing stands out – they play solidly. Look through their moves on the board to prepare.</p>
      ) : (
        <ol className="sc-steps">
          {steps.map((s, i) => (
            <li key={i} className={TONE_CLASS[s.tone]}>
              <span className="sc-step-n">{i + 1}</span>
              <div className="grow">
                <strong>{s.title}</strong>
                <p>{s.text}</p>
                {s.line && <LineChip line={s.line} onClick={() => onShow(s.line!)} />}
                {s.href && (
                  <a className="sc-more" href={s.href}>
                    Learn the trap <Icon name="right" size={14} />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <div className="sc-actions">
        <LinkButton variant="primary" icon="play" href={href('/play', { scout: `${site}:${user}`, side: me })}>
          Spar vs their openings
        </LinkButton>
      </div>
    </section>
  );
}

function FactsCard({ facts }: { facts: Fact[] }) {
  if (!facts.length) return null;
  return (
    <section className="card sc-card">
      <CardHead icon="spark" title="Good to know" sub={<><i className="sc-dot tone-good" /> good news for you · <i className="sc-dot tone-bad" /> be careful</>} />
      <div className="sc-facts">
        {facts.map((f, i) => (
          <div key={i} className={`sc-fact ${TONE_CLASS[f.tone]}`}>
            <span className="sc-ic sm" aria-hidden>
              <Icon name={f.icon} size={15} />
            </span>
            <span>
              <strong>{f.title}</strong>
              {f.text && <span className="muted small block">{f.text}</span>}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function TrapsCard({ report }: { report: ReturnType<typeof trapReport> }) {
  const groups = [
    { key: 'fell', title: 'Falls for', tone: 'tone-good', items: report.fellFor.map((h) => ({ h, text: h.sprung > 1 ? `${h.sprung} times` : 'once' })) },
    { key: 'sets', title: 'Sets', tone: 'tone-bad', items: report.sets.map((h) => ({ h, text: h.sprung ? `worked ${h.sprung === 1 ? 'once' : h.sprung + ' times'}` : 'tries it' })) },
    { key: 'dodged', title: 'Knows how to avoid', tone: 'tone-info', items: report.dodged.map((h) => ({ h, text: '' })) },
  ].filter((g) => g.items.length);
  return (
    <section className="card sc-card">
      <CardHead icon="bulb" title="Traps" sub={groups.length ? 'Tap one to learn it.' : undefined} />
      {groups.length === 0 ? (
        <p className="muted">None of the traps in our library came up in their games.</p>
      ) : (
        groups.map((g) => (
          <div key={g.key} className={`sc-trap-group ${g.tone}`}>
            <span className="sc-group-label">{g.title}</span>
            {g.items.slice(0, 4).map(({ h, text }) => (
              <a key={h.trap.id} className="sc-row" href={`#/traps/${h.trap.id}`}>
                <span className="grow">
                  <strong>{h.trap.name}</strong>
                  <span className="muted small block">{h.trap.opening}</span>
                </span>
                {text && <span className="sc-pill">{text}</span>}
                <Icon name="right" size={15} />
              </a>
            ))}
          </div>
        ))
      )}
    </section>
  );
}

function LeaksCard({ games, them, user, onShow }: { games: Game[]; them: Side; user: string; onShow: (l: string[]) => void }) {
  const [st, setSt] = useState<{ done: boolean; leaks: Leak[] }>({ done: false, leaks: [] });
  useEffect(() => {
    const ctrl = new AbortController();
    setSt({ done: false, leaks: [] });
    const pos = playerPositions(
      games.filter((g) => g.color === them),
      18,
    );
    findLeaks(pos, { minTimes: 3, maxChecks: 10, signal: ctrl.signal })
      .then((leaks) => !ctrl.signal.aborted && setSt({ done: true, leaks }))
      .catch(() => !ctrl.signal.aborted && setSt({ done: true, leaks: [] }));
    return () => ctrl.abort();
  }, [games, them]);
  return (
    <section className="card sc-card">
      <CardHead icon="alert" title="Where they leave the main road" sub="Moves they repeat that masters rarely choose – and how they do after them." />
      {!st.done ? (
        <p className="muted sc-checking">
          <Spinner /> Comparing with master games…
        </p>
      ) : st.leaks.length === 0 ? (
        <p className="muted">No repeated slips in their openings – {user} knows their lines.</p>
      ) : (
        <div className="sc-leaks">
          {[...st.leaks]
            .sort((a, b) => a.played.score - b.played.score)
            .slice(0, 4)
            .map((l) => {
              const form = formOf(l.played.score, l.played.n);
              return (
            <button key={l.pos.key} className="sc-row sc-leak" onClick={() => onShow([...l.pos.path, l.played.san])}>
              <span className="grow">
                <span className="mono small muted block">{formatLine(l.pos.path.slice(-4), l.pos.path.length - Math.min(4, l.pos.path.length))}</span>
                <span>
                  They play <strong className={form === 'weak' ? 'bad-move' : ''}>{formatLine([l.played.san], l.pos.path.length)}</strong>, masters prefer{' '}
                  <strong>{formatLine([l.masterTop.san], l.pos.path.length)}</strong>
                </span>
              </span>
              <span className={`sc-form form-${form}`}>{FORM_LABEL[form]}</span>
            </button>
              );
            })}
        </div>
      )}
    </section>
  );
}

function PrepCard({ prep, me, user }: { prep: ReturnType<typeof prepCheck>; me: Side; user: string }) {
  const [adding, setAdding] = useState<string[] | null>(null);
  return (
    <section className="card sc-card">
      <CardHead icon="layers" title="Your prep vs theirs" sub={prep.reps ? `Your ${sideName(me)} repertoire against what ${user} plays.` : undefined} />
      {prep.reps === 0 ? (
        <div className="sc-empty">
          <p className="muted">You don’t have a {sideName(me)} repertoire yet. Make one and this shows where {user} takes you out of it.</p>
          <LinkButton size="sm" href="#/repertoire" icon="plus">
            Start a repertoire
          </LinkButton>
        </div>
      ) : (
        <>
          <div className="sc-cover">
            <div className="sc-cover-bar" aria-hidden>
              <span style={{ width: `${Math.round(prep.cover * 100)}%` }} />
            </div>
            <span>
              {prep.cover >= 0.85 ? 'You’re ready for almost everything they play.' : prep.cover >= 0.5 ? 'You’re ready for most of what they play.' : 'They often take you out of your prep.'}
            </span>
          </div>
          {prep.gaps.length > 0 && (
            <div className="sc-trap-group tone-bad">
              <span className="sc-group-label">Not in your prep yet</span>
              {prep.gaps.map((g, i) => (
                <div key={i} className="sc-row">
                  <span className="grow">
                    <span className="mono small muted block">{g.line.length ? formatLine(g.line.slice(-4), g.line.length - Math.min(4, g.line.length)) : 'Move 1'}</span>
                    <span>
                      They play <strong>{formatLine([g.san], g.line.length)}</strong> <span className="muted small">· {oftenWord(g.share).toLowerCase()}</span>
                    </span>
                  </span>
                  <Button size="sm" icon="plus" onClick={() => setAdding([...g.line, g.san])}>
                    Add
                  </Button>
                </div>
              ))}
            </div>
          )}
          {prep.ready.length > 0 && (
            <div className="sc-trap-group tone-good">
              <span className="sc-group-label">Ready for</span>
              <div className="sc-ready">
                {prep.ready.map((h, i) => (
                  <span key={i} className="sc-pill mono">
                    {formatLine([...h.line.slice(-2), h.san], h.line.length - Math.min(2, h.line.length))}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      {adding && <AddToRepertoireDialog line={adding} side={me} openAt={adding} onClose={() => setAdding(null)} />}
    </section>
  );
}

function LatelyCard({ fresh, latest, fams, onShow }: { fresh: ReturnType<typeof newLately>; latest: Game[]; fams: ReturnType<typeof families>; onShow: (l: string[]) => void }) {
  const ago = (t: number) => {
    const d = Math.floor((Date.now() - t) / 86400000);
    return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : `${Math.floor(d / 30)} mo ago`;
  };
  return (
    <section className="card sc-card">
      <CardHead icon="clock" title="Lately" />
      {fresh.length > 0 && (
        <div className="sc-trap-group tone-bad">
          <span className="sc-group-label">New in their games</span>
          <div className="sc-ready">
            {fresh.map((f) => {
              const fam = fams.find((x) => x.name === f.name);
              return (
                <button key={f.name + f.color} className="sc-pill sc-pill-btn" onClick={() => fam && onShow(fam.line)} disabled={!fam}>
                  {f.name} <span className="muted">· their {sideName(f.color)} games</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="sc-games">
        {latest.slice(0, 5).map((g) => (
          <div key={g.id} className="rg-row">
            <a className="sc-row rg-main" href={href('/analysis', { moves: movesParam(g.moves ? g.moves.split(' ') : g.sans), side: g.color })}>
              <span className={`sc-result r-${g.score === 1 ? 'w' : g.score === 0 ? 'l' : 'd'}`}>{g.score === 1 ? 'Won' : g.score === 0 ? 'Lost' : 'Drew'}</span>
              <span className="grow">
                <span className="ellipsis block">{g.opening}</span>
                <span className="muted small">
                  as {sideName(g.color)} vs {g.opponent} · {ago(g.at)}
                </span>
              </span>
            </a>
            <a className="rg-ext" href={g.url} target="_blank" rel="noreferrer" title="Open on the site" aria-label="Open on the site">
              <Icon name="external" size={14} />
            </a>
          </div>
        ))}
      </div>
    </section>
  );
}

function OpeningsCard({ fams, them, user, onShow }: { fams: ReturnType<typeof families>; them: Side; user: string; onShow: (l: string[]) => void }) {
  if (!fams.length) return null;
  return (
    <section className="card sc-card">
      <CardHead icon="book" title={`Their openings as ${sideName(them)}`} sub="Tap one to see it on the board." />
      <div className="sc-openings">
        {fams.slice(0, 7).map((f) => {
          const form = formOf(f.pts / f.n, f.n);
          return (
            <button key={f.name} className="sc-row sc-open" onClick={() => onShow(f.line)}>
              <span className="grow">
                <strong className="ellipsis block">{f.name}</strong>
                <span className="sc-often">
                  <span className="sc-bar" aria-hidden>
                    <span style={{ width: `${Math.max(6, Math.round(f.share * 100))}%` }} />
                  </span>
                  <span className="muted small">{oftenWord(f.share)}</span>
                </span>
              </span>
              <span className={`sc-form form-${form}`} title={`${user}: ${FORM_LABEL[form].toLowerCase()} here`}>
                {FORM_LABEL[form]}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function TreeCard({ idx, me, user, path, setPath }: { idx: MoveIndex; me: Side; user: string; path: string[]; setPath: (p: string[]) => void }) {
  const fen = fenAfter(path);
  const moves = movesAt(idx, fen);
  const total = moves.reduce((a, m) => a + m.n, 0);
  const turn: Side = path.length % 2 === 0 ? 'w' : 'b';
  const theirTurn = turn !== me;
  const [adding, setAdding] = useState(false);
  const lastMove = path.length ? lastMoveSquares(path) : undefined;
  const shown = moves.filter((m) => m.n / total >= 0.03 || m.n >= 2).slice(0, 6);
  const play = (san: string) => setPath([...path, san]);

  return (
    <section className="card sc-card sc-tree">
      <div className="sc-tree-top">
        <span className="sc-tree-kicker">{theirTurn ? `${user} plays…` : `What their opponents tried…`}</span>
        <MoveStrip sans={path} ply={path.length} onSelect={(p) => setPath(path.slice(0, p))} />
      </div>
      <Board
        fen={fen}
        orientation={me}
        movable="both"
        lastMove={lastMove}
        evalBar={false}
        shapes={shown.slice(0, 3).map((m, i) => {
          const c = new Chess(fen).move(m.san);
          return { orig: c.from, dest: c.to, brush: i === 0 ? (theirTurn ? 'red' : 'green') : 'paleGrey' };
        })}
        onMove={(from, to) => {
          try {
            const m = new Chess(fen).move({ from, to, promotion: 'q' });
            play(m.san);
          } catch {
            return false;
          }
        }}
      />
      <div className="sc-tree-nav">
        <button className="icon-btn" onClick={() => setPath([])} disabled={!path.length} aria-label="Back to the start">
          <Icon name="first" />
        </button>
        <button className="icon-btn" onClick={() => setPath(path.slice(0, -1))} disabled={!path.length} aria-label="Back one move">
          <Icon name="left" />
        </button>
        <span className="grow" />
        <a className="icon-btn" href={href('/analysis', { moves: movesParam(path) || undefined })} aria-label="Open in the analysis board">
          <Icon name="compass" />
        </a>
        <button className="icon-btn" onClick={() => setAdding(true)} disabled={!path.length} aria-label="Add this line to my repertoire">
          <Icon name="plus" />
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="muted sc-tree-empty">{total ? 'Only one game reached this – no pattern yet.' : `${user} hasn’t had this position.`}</p>
      ) : (
        <div className="sc-tree-moves">
          {shown.map((m) => {
            const form = formOf(m.pts / m.n, m.n);
            return (
              <button key={m.san} className="sc-tmove" onClick={() => play(m.san)}>
                <strong className="mono">{formatLine([m.san], path.length)}</strong>
                <span className="sc-often grow">
                  <span className="sc-bar" aria-hidden>
                    <span style={{ width: `${Math.max(6, Math.round((m.n / total) * 100))}%` }} />
                  </span>
                  <span className="muted small">{oftenWord(m.n / total)}</span>
                </span>
                <span className={`sc-form form-${form}`} title={`${user} ${FORM_LABEL[form].toLowerCase()} after it (${m.n} games)`}>
                  {FORM_LABEL[form]}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {adding && <AddToRepertoireDialog line={path} side={me} suggestedName={`Against ${user}`} onClose={() => setAdding(false)} />}
    </section>
  );
}
