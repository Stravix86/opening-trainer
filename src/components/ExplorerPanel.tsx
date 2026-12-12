import type React from 'react';
import {
  MIN_RELIABLE_GAMES,
  RATING_BANDS,
  SPEED_SETS,
  pct,
  setDbSetting,
  sourceLabel,
  useExplorer,
  useExplorerSource,
} from '../lib/explorer';
import { connectLichess, disconnectLichess, useLichessAuth } from '../lib/lichessAuth';
import { libraryMovesAt } from '../lib/libraryIndex';
import { moveInsights, TAG_LABEL } from '../lib/moveInsights';
import { turnOf } from '../lib/chess';
import { Fragment } from 'react';
import { Button, GamesCount, Icon, InfoTip, ResultBar, Spinner } from './ui';

/** Choose the statistics source: Lichess Masters, or Lichess online games filtered by rating and speed. */
export function DbPicker({ compact = false }: { compact?: boolean }) {
  const { setting, connected } = useExplorerSource();
  const auth = useLichessAuth();
  const wantsLichess = setting.db === 'lichess';
  return (
    <div className={`db-picker ${compact ? 'compact' : ''}`}>
      <div className="seg seg-sm" role="radiogroup" aria-label="Games database">
        <button role="radio" aria-checked={wantsLichess} className={wantsLichess ? 'active' : ''} onClick={() => setDbSetting({ db: 'lichess' })}>
          Lichess online
        </button>
        <button role="radio" aria-checked={!wantsLichess} className={!wantsLichess ? 'active' : ''} onClick={() => setDbSetting({ db: 'masters' })}>
          Masters
        </button>
      </div>
      {wantsLichess && connected && (
        <>
          <select className="select select-sm" value={setting.band} onChange={(e) => setDbSetting({ band: e.target.value })} aria-label="Rating range">
            {RATING_BANDS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          {!compact && (
            <select className="select select-sm" value={setting.speed} onChange={(e) => setDbSetting({ speed: e.target.value })} aria-label="Time controls">
              {SPEED_SETS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          )}
        </>
      )}
      {wantsLichess && !connected && (
        <div className="db-connect">
          <span className="muted xsmall">
            {auth.status === 'connecting'
              ? 'Connecting…'
              : auth.error || 'Lichess asks you to sign in to use its online games database. Showing Masters until then.'}
          </span>
          <Button size="sm" variant="primary" onClick={() => connectLichess()} disabled={auth.status === 'connecting'}>
            Connect Lichess
          </Button>
        </div>
      )}
      {wantsLichess && connected && !compact && (
        <span className="muted xsmall">
          Signed in as {auth.auth?.username} ·{' '}
          <button className="linkish xsmall" onClick={disconnectLichess}>
            disconnect
          </button>
        </span>
      )}
    </div>
  );
}

export function StatsExplainer() {
  return (
    <>
      <strong>What these numbers mean.</strong> Each row shows how games continued from this position in the{' '}
      <a href="https://lichess.org/analysis#explorer" target="_blank" rel="noreferrer">
        Lichess opening explorer
      </a>
      : either <em>Lichess online</em> games (filtered to the rating range and time controls you pick – closest to what your
      opponents actually play) or <em>Masters</em> (over-the-board games between strong, mostly titled players). The bar shows
      the share of games won by White, drawn, and won by Black – results, not a computer evaluation. Rows with fewer than{' '}
      {MIN_RELIABLE_GAMES} games are faded: the sample is too small to be reliable.
    </>
  );
}

export function ExplorerPanel({
  fen,
  onPlay,
  repMoves,
  title = 'Candidate moves',
  maxRows = 12,
}: {
  fen: string;
  onPlay?: (san: string) => void;
  repMoves?: Set<string>;
  title?: string;
  maxRows?: number;
}) {
  const { src } = useExplorerSource();
  const st = useExplorer(fen, src);
  const lib = libraryMovesAt(fen);

  const header = (
    <>
      <div className="panel-head">
        <h3>
          {title} <span className="muted small">· {sourceLabel(src)}</span>
        </h3>
        <InfoTip>
          <StatsExplainer />
        </InfoTip>
      </div>
      <DbPicker compact />
    </>
  );

  const fallback = lib.length > 0 && (
    <div className="fallback">
      <div className="muted small">Moves from this site’s opening library (no statistics):</div>
      <div className="chips">
        {lib.map((m) => (
          <button key={m.san} className="chip" onClick={() => onPlay?.(m.san)} title={m.sources.map((s) => s.variation?.name ?? s.opening.name).join(', ')}>
            {m.san}
            {repMoves?.has(m.san) && <Icon name="check" size={13} />}
          </button>
        ))}
      </div>
    </div>
  );

  const stale = st.status === 'loading' ? st.stale : undefined;
  if ((st.status === 'loading' && !stale) || st.status === 'idle')
    return (
      <div className="explorer-panel">
        {header}
        <div className="ex-loading">
          <Spinner /> Loading statistics…
        </div>
      </div>
    );

  if (st.status === 'error')
    return (
      <div className="explorer-panel">
        {header}
        <div className="notice notice-warn">
          <Icon name="cloudOff" />
          <div>
            <strong>Statistics unavailable.</strong> {st.error.message}
            <div style={{ marginTop: 8 }}>
              <Button size="sm" icon="retry" onClick={st.retry}>
                Retry
              </Button>
            </div>
          </div>
        </div>
        {fallback}
      </div>
    );

  const d = st.data ?? stale!.data;
  const shownFen = st.data ? fen : stale!.fen;
  if (!d.moves.length && !stale)
    return (
      <div className="explorer-panel">
        {header}
        <div className="notice">
          <Icon name="info" />
          <div>
            No {src.db === 'masters' ? 'master' : 'Lichess'} games {d.total ? 'continued from' : 'reached'} this position with these filters. That
            usually means the line is rare – it may still be perfectly playable.
          </div>
        </div>
        {fallback}
      </div>
    );

  const libSet = new Set(lib.map((m) => m.san));
  const insights = moveInsights(d, turnOf(shownFen), MIN_RELIABLE_GAMES);
  const play = stale ? undefined : onPlay;
  return (
    <div className="explorer-panel">
      {header}
      {stale && <div className="ex-busy" aria-hidden />}
      <table className={`ex-table ${stale ? 'is-stale' : ''}`} aria-busy={!!stale}>
        <thead>
          <tr>
            <th>Move</th>
            <th className="num">Games</th>
            <th>
              <span className="legend">
                <i className="lw" /> White <i className="ld" /> Draw <i className="lb" /> Black
              </span>
            </th>
          </tr>
        </thead>
        {/* Rows are reused by position in the list (not re-mounted), so when you move on each
            result bar glides from the old percentages to the new ones, like on Lichess. */}
        <tbody>
          {d.moves.filter((m, i) => i < maxRows || insights.get(m.san)?.tags.includes('gem')).map((m, i) => {
            const small = m.total < MIN_RELIABLE_GAMES;
            const ins = insights.get(m.san);
            return (
              <Fragment key={i}>
              <tr
                style={{ '--i': i } as React.CSSProperties}
                className={`ex-main ${play ? 'clickable' : ''} ${small ? 'small-sample' : ''}`}
                onClick={() => play?.(m.san)}
                tabIndex={play ? 0 : undefined}
                onKeyDown={(e) => e.key === 'Enter' && play?.(m.san)}
              >
                <td className="ex-move">
                  <strong>{m.san}</strong>
                  {ins?.tags.includes('gem') && (
                    <span className="ex-gem" title="Rare gem: seldom played, but scores well" aria-label="Rare gem">
                      💎
                    </span>
                  )}
                  {repMoves?.has(m.san) && (
                    <span className="in-rep" title="In your repertoire">
                      <Icon name="check" size={13} />
                    </span>
                  )}
                  {libSet.has(m.san) && !repMoves?.has(m.san) && (
                    <span className="in-lib" title="Covered in the opening library">
                      <Icon name="book" size={12} />
                    </span>
                  )}
                </td>
                <td className="num">
                  <GamesCount n={m.total} />
                  <span className="muted small"> {Math.round(pct(m.total, d.total))}%</span>
                </td>
                <td className="bar-cell">
                  <ResultBar white={m.white} draws={m.draws} black={m.black} compact />
                </td>
              </tr>
              {ins && (
                <tr style={{ '--i': i } as React.CSSProperties} className={`ex-note ${play ? 'clickable' : ''} ${small ? 'small-sample' : ''}`} onClick={() => play?.(m.san)}>
                  <td colSpan={3}>
                    {ins.tags.map((t) => (
                      <span key={t} className={`mi-tag mi-${t}`}>
                        {TAG_LABEL[t]}
                      </span>
                    ))}
                    <span className="mi-text">{ins.text}</span>
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>All</td>
            <td className="num">
              <GamesCount n={d.total} />
            </td>
            <td className="bar-cell">
              <ResultBar white={d.white} draws={d.draws} black={d.black} compact />
            </td>
          </tr>
        </tfoot>
      </table>
      {d.total < MIN_RELIABLE_GAMES && (
        <p className="muted small">Only {d.total} master games reached this position – treat percentages with caution.</p>
      )}
    </div>
  );
}
