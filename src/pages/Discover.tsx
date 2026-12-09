import { useMemo } from 'react';
import { Board } from '../components/Board';
import { Icon, LinkButton, SideBadge } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares } from '../lib/chess';
import { href, replaceQuery, useRoute } from '../lib/router';
import { allEntries, SLOT_LABEL, slotOf, STYLES, styleInfo, type Entry, type Slot } from '../data/styles';
import type { StyleId } from '../data/types';

export function DiscoverPage() {
  const route = useRoute();
  const wanted = route.query.get('style') as StyleId | null;
  const style = STYLES.find((s) => s.id === wanted)?.id ?? null;
  const entries = allEntries();
  const counts = useMemo(() => {
    const m = new Map<StyleId, number>();
    entries.forEach((e) => e.styles.forEach((s) => m.set(s, (m.get(s) ?? 0) + 1)));
    return m;
  }, [entries]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Openings by style</h1>
          <p className="lead">Pick the kind of game you enjoy – every opening and variation in the library is sorted into styles.</p>
        </div>
        <LinkButton href="#/quiz" variant="primary" icon="spark">
          Not sure? Take the quiz
        </LinkButton>
      </div>

      <div className="style-grid" role="tablist" aria-label="Styles">
        {STYLES.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={style === s.id}
            className={`style-chip ${style === s.id ? 'active' : ''}`}
            onClick={() => replaceQuery({ style: style === s.id ? undefined : s.id })}
          >
            <span className="style-icon">
              <Icon name={s.icon} size={18} />
            </span>
            <span className="style-text">
              <strong>{s.label}</strong>
              <span className="xsmall muted">{counts.get(s.id) ?? 0} lines</span>
            </span>
          </button>
        ))}
      </div>

      {style ? <StyleSection style={style} entries={entries.filter((e) => e.styles.includes(style))} /> : <Overview entries={entries} />}
    </div>
  );
}

function StyleSection({ style, entries }: { style: StyleId; entries: Entry[] }) {
  const info = styleInfo(style);
  const slots: Slot[] = ['white', 'vsE4', 'vsD4', 'other'];
  return (
    <div className="style-section">
      <div className="style-banner">
        <span className="style-icon big">
          <Icon name={info.icon} size={24} />
        </span>
        <div>
          <h2 className="h3">{info.label}</h2>
          <p className="muted">{info.blurb}</p>
        </div>
      </div>
      {slots.map((slot) => {
        const list = entries.filter((e) => slotOf(e.opening) === slot).sort((a, b) => Number(b.hasLesson) - Number(a.hasLesson) || a.variation.ratings.difficulty - b.variation.ratings.difficulty);
        if (!list.length) return null;
        return (
          <section key={slot} className="slot-block">
            <h3 className="slot-title">{SLOT_LABEL[slot]}</h3>
            <div className="entry-grid">
              {list.map((e) => (
                <EntryCard key={e.opening.id + e.variation.id} e={e} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className={`meter ${value >= 4 ? 'high' : ''}`} title={`${label}: ${value} of 5`}>
      <span className="meter-label">
        {label} <b>{value}/5</b>
      </span>
      <span className="meter-track">
        {[1, 2, 3, 4, 5].map((i) => (
          <i key={i} className={i <= value ? 'on' : ''} />
        ))}
      </span>
    </div>
  );
}

export function EntryCard({ e, why }: { e: Entry; why?: string }) {
  const sans = e.variation.moves.split(' ');
  const r = e.variation.ratings;
  const to = e.hasLesson ? href(`/lesson/${e.opening.id}`, { chapter: e.variation.chapter }) : `#/opening/${e.opening.id}`;
  return (
    <a className="ocard" href={to} title={formatLine(sans)}>
      <div className="ocard-board">
        <Board preview fen={fenAfter(sans)} orientation={e.opening.side} lastMove={lastMoveSquares(sans)} evalBar={false} />
      </div>
      <div className="ocard-body">
        <div className="ocard-top">
          <span className={`dot side-${e.opening.side}`} />
          {e.opening.side === 'w' ? 'White' : 'Black'}
          <span className="ocard-eco">{e.variation.eco}</span>
        </div>
        <div className="ocard-name">{e.opening.name}</div>
        <div className="ocard-var">{e.variation.name}</div>
        {why && <p className="ocard-why">{why}</p>}
        <div className="ocard-meters">
          <Meter label="Theory" value={r.theory} />
          <Meter label="Difficulty" value={r.difficulty} />
        </div>
        <div className="ocard-tags">{e.styles.map((s) => styleInfo(s).label).join(' · ')}</div>
      </div>
      <div className="ocard-foot">
        <span>{e.hasLesson ? 'Learn it' : 'View opening'}</span>
        <Icon name="right" size={16} />
      </div>
    </a>
  );
}

function Overview({ entries }: { entries: Entry[] }) {
  return (
    <div className="style-overview">
      {STYLES.map((s) => {
        const list = entries.filter((e) => e.styles.includes(s.id) && e.hasLesson).slice(0, 4);
        return (
          <section key={s.id} className="card overview-row">
            <div className="overview-head">
              <span className="style-icon">
                <Icon name={s.icon} size={18} />
              </span>
              <div className="grow">
                <strong>{s.label}</strong>
                <div className="muted small">{s.blurb}</div>
              </div>
              <button className="linkish small nowrap" onClick={() => replaceQuery({ style: s.id })}>
                See all <Icon name="right" size={14} />
              </button>
            </div>
            <div className="overview-list">
              {list.map((e) => (
                <a key={e.opening.id + e.variation.id} className="overview-item" href={href(`/lesson/${e.opening.id}`, { chapter: e.variation.chapter })}>
                  <SideBadge side={e.opening.side} />
                  <span className="clamp-1">
                    {e.opening.name.replace(/ \(.*\)$/, '')} · <span className="muted">{e.variation.name}</span>
                  </span>
                </a>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
