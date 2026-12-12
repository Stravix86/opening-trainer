import { useEffect, useMemo, useState } from 'react';
import { useLichessAuth } from '../lib/lichessAuth';
import { cachedGames, familyName, loadGames, type Site } from '../lib/games';
import { botById } from '../lib/bot';
import { getOpening } from '../data/openings';
import { analysisLink, gameLink } from '../lib/gameLink';
import { Icon } from './ui';

/** Your latest games in one list: Lichess, Chess.com and games against the bot here. */

type Source = Site | 'bot';
interface Row {
  key: string;
  source: Source;
  at: number;
  score: number;
  title: string;
  detail: string;
  /** Where a tap goes: the game on our analysis board when we have its moves. */
  url: string;
  /** The game on Lichess or Chess.com. */
  siteUrl?: string;
}

const SOURCE_LABEL: Record<Source, string> = { lichess: 'Lichess', chesscom: 'Chess.com', bot: 'Bot' };
const SHOW = 6;
const FETCH = 20;

function ago(t: number): string {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  if (h < 48) return 'yesterday';
  const d = Math.round(h / 24);
  return d < 31 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function readNames(): { lichess: string; chesscom: string } {
  try {
    return { lichess: '', chesscom: '', ...JSON.parse(localStorage.getItem('ot.usernames') || '{}') };
  } catch {
    return { lichess: '', chesscom: '' };
  }
}

interface Played {
  t: number;
  o: string;
  bot: string;
  side: 'w' | 'b';
  result: 'win' | 'loss' | 'draw';
  m?: string;
}
function botRows(): Row[] {
  let h: Played[] = [];
  try {
    h = JSON.parse(localStorage.getItem('ot.play.history') || '[]');
  } catch {
    /* ignore */
  }
  return h.slice(0, FETCH).map((p) => {
    const sans = p.m ? p.m.split(' ').filter(Boolean) : [];
    const op = p.o ? getOpening(p.o) : undefined;
    const bot = botById(p.bot).name;
    const youWin = p.result === 'win';
    const res = p.result === 'draw' ? '1/2-1/2' : youWin === (p.side === 'w') ? '1-0' : '0-1';
    return {
      key: `bot:${p.t}`,
      source: 'bot' as const,
      at: p.t,
      score: p.result === 'win' ? 1 : p.result === 'loss' ? 0 : 0.5,
      title: `vs ${bot}`,
      detail: [op?.name ?? 'Free play', sans.length ? `${Math.ceil(sans.length / 2)} moves` : ''].filter(Boolean).join(' · '),
      url: sans.length
        ? analysisLink(sans, p.side, { white: p.side === 'w' ? 'You' : bot, black: p.side === 'w' ? bot : 'You', res, op: op?.name })
        : '#/play',
    };
  });
}

export function RecentGames() {
  const lichessMe = useLichessAuth().auth?.username ?? '';
  const names = useMemo(() => {
    const n = readNames();
    return { lichess: n.lichess || lichessMe, chesscom: n.chesscom };
  }, [lichessMe]);
  const bots = useMemo(botRows, []);
  const [online, setOnline] = useState<Record<Site, Row[]>>({ lichess: [], chesscom: [] });
  const [loading, setLoading] = useState<Site[]>([]);
  const [failed, setFailed] = useState<Site[]>([]);
  const [filter, setFilter] = useState<Source | 'all'>('all');

  useEffect(() => {
    const ctrl = new AbortController();
    (['lichess', 'chesscom'] as Site[]).forEach((site) => {
      const user = names[site];
      if (!user) return;
      const toRows = (gs: NonNullable<ReturnType<typeof cachedGames>>) =>
        gs.slice(0, FETCH).map<Row>((g) => ({
          key: `${site}:${g.id}`,
          source: site,
          at: g.at,
          score: g.score,
          title: `vs ${g.opponent}${g.opponentRating ? ` (${g.opponentRating})` : ''}`,
          detail: [cap(g.speed), familyName(g.opening)].filter(Boolean).join(' · '),
          url: gameLink(g, user),
          siteUrl: g.url,
        }));
      // Use the games "Check my games" already downloaded when it can; otherwise fetch just the last few.
      const hit = cachedGames(site, user, 200) ?? cachedGames(site, user, FETCH);
      if (hit) {
        setOnline((o) => ({ ...o, [site]: toRows(hit) }));
        return;
      }
      setLoading((l) => [...l, site]);
      loadGames(site, user, FETCH, undefined, ctrl.signal)
        .then((gs) => setOnline((o) => ({ ...o, [site]: toRows(gs) })))
        .catch((e) => {
          if ((e as Error).name !== 'AbortError') setFailed((f) => [...f, site]);
        })
        .finally(() => setLoading((l) => l.filter((x) => x !== site)));
    });
    return () => ctrl.abort();
  }, [names]);

  const all = useMemo(() => [...online.lichess, ...online.chesscom, ...bots].sort((a, b) => b.at - a.at), [online, bots]);
  const sources = (['lichess', 'chesscom', 'bot'] as Source[]).filter((s) => all.some((r) => r.source === s));
  const rows = (filter === 'all' ? all : all.filter((r) => r.source === filter)).slice(0, SHOW);
  const hasNames = !!(names.lichess || names.chesscom);
  const busy = loading.length > 0 && !all.length;

  if (!hasNames && !bots.length) {
    return (
      <section className="card rg-card rg-empty">
        <span className="rg-empty-icon" aria-hidden>
          <Icon name="chart" size={20} />
        </span>
        <span className="grow">
          <strong>See your recent games here</strong>
          <span className="muted small block">Add your Lichess or Chess.com name, or play the bot.</span>
        </span>
        <a href="#/games" className="link small nowrap">
          Add name
        </a>
      </section>
    );
  }

  return (
    <section className="card rg-card">
      <div className="rg-head">
        <h2 className="home-h2">Recent games</h2>
        {sources.length > 1 && (
          <div className="rg-filter" role="tablist" aria-label="Show games from">
            {(['all', ...sources] as (Source | 'all')[]).map((s) => (
              <button key={s} role="tab" aria-selected={filter === s} className={filter === s ? 'on' : ''} onClick={() => setFilter(s)}>
                {s === 'all' ? 'All' : SOURCE_LABEL[s]}
              </button>
            ))}
          </div>
        )}
      </div>

      {busy && (
        <div className="rg-list" aria-busy>
          {[0, 1, 2].map((i) => (
            <div key={i} className="rg-row rg-skel" />
          ))}
        </div>
      )}

      {!busy && rows.length > 0 && (
        <div className="rg-list">
          {rows.map((r) => (
            <div key={r.key} className="rg-row">
              <a className="rg-main" href={r.url} aria-label={`${r.title}, ${r.score === 1 ? 'won' : r.score === 0 ? 'lost' : 'drew'} – open on the analysis board`}>
                <span className={`sc-result r-${r.score === 1 ? 'w' : r.score === 0 ? 'l' : 'd'}`}>{r.score === 1 ? 'Won' : r.score === 0 ? 'Lost' : 'Drew'}</span>
                <span className="grow">
                  <strong className="ellipsis block">{r.title}</strong>
                  <span className="muted small ellipsis block">{r.detail}</span>
                </span>
                <span className="rg-meta">
                  {filter === 'all' && <span className={`rg-src src-${r.source}`}>{SOURCE_LABEL[r.source]}</span>}
                  <span className="muted small nowrap">{ago(r.at)}</span>
                </span>
                <Icon name="right" size={15} className="rg-go" />
              </a>
              {r.siteUrl && (
                <a className="rg-ext" href={r.siteUrl} target="_blank" rel="noreferrer" title={`Open on ${SOURCE_LABEL[r.source]}`} aria-label={`Open on ${SOURCE_LABEL[r.source]}`}>
                  <Icon name="external" size={15} />
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {!busy && !rows.length && <p className="muted small">No games yet.</p>}

      <div className="rg-foot muted small">
        {failed.length > 0 && <span>Couldn’t load {failed.map((s) => SOURCE_LABEL[s]).join(' and ')} right now. </span>}
        {!hasNames ? (
          <a href="#/games" className="link">
            Add your Lichess or Chess.com name
          </a>
        ) : (
          <a href="#/games" className="link">
            Check all my games
          </a>
        )}
      </div>
    </section>
  );
}
