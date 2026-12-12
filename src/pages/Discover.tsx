import { useEffect, useMemo, useRef } from 'react';
import { Board } from '../components/Board';
import type React from 'react';
import { Icon } from '../components/ui';
import { fenAfter, formatLine, lastMoveSquares } from '../lib/chess';
import { href, replaceQuery, useRoute } from '../lib/router';
import { allEntries, SLOT_LABEL, slotOf, STYLES, styleInfo, type Entry, type Slot } from '../data/styles';
import type { StyleId } from '../data/types';

/** Colour, plain-English feel and "for you if" per style – the look of the Styles page. */
const LOOK: Record<StyleId, { color: string; feel: string; forYou: string }> = {
  gambit: { color: '#f59e0b', feel: 'You give away a pawn early to get your pieces out fast and start an attack.', forYou: 'you like the initiative more than material and don’t mind being a pawn down.' },
  aggressive: { color: '#ef4444', feel: 'You aim straight at the enemy king and keep making threats.', forYou: 'you like to be the one asking the questions.' },
  tactical: { color: '#a855f7', feel: 'Lots of captures, checks and tricks – every move matters.', forYou: 'you enjoy calculating and spotting combinations.' },
  dynamic: { color: '#06b6d4', feel: 'Both sides have chances. Active pieces matter more than a tidy pawn structure.', forYou: 'you like lively, unbalanced games.' },
  risky: { color: '#f97316', feel: 'Wild positions that can swing either way – big wins, and sometimes big losses.', forYou: 'you’d rather win or lose than draw.' },
  solid: { color: '#22c55e', feel: 'Safe, sturdy positions with few weaknesses. Hard to beat.', forYou: 'you want to avoid early disasters and outlast your opponent.' },
  positional: { color: '#3b82f6', feel: 'Slow plans: better squares, better pawns, small advantages that grow.', forYou: 'you enjoy planning more than calculating.' },
  system: { color: '#14b8a6', feel: 'The same set-up against almost anything, so there’s little to memorise.', forYou: 'you want to play well quickly without learning lots of theory.' },
  rare: { color: '#ec4899', feel: 'Unusual lines most opponents won’t know.', forYou: 'you like surprising people and taking them out of their comfort zone.' },
};
const styleVar = (id: StyleId) => ({ '--sc': LOOK[id].color }) as React.CSSProperties;

const SLOT_TABS: { slot: Slot; label: string }[] = [
  { slot: 'white', label: 'As White' },
  { slot: 'vsE4', label: 'Black vs 1.e4' },
  { slot: 'vsD4', label: 'Black vs 1.d4' },
  { slot: 'other', label: 'Black, other' },
];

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
    <div className="page styles-page">
      <div className="page-head compact">
        <div>
          <h1>What’s your style?</h1>
          <p className="lead">Every opening leads to a certain kind of game. Pick the one that sounds most fun – we’ll show you openings that play that way.</p>
          {!style && (
            <a className="quiz-link phone-only" href="#/quiz">
              Not sure? Take the quick quiz <Icon name="right" size={14} />
            </a>
          )}
        </div>
      </div>

      <div className="style-tiles" role="tablist" aria-label="Styles">
        {STYLES.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={style === s.id}
            className={`style-tile ${style === s.id ? 'active' : ''} ${style && style !== s.id ? 'dim' : ''}`}
            style={styleVar(s.id)}
            onClick={() => replaceQuery({ style: style === s.id ? undefined : s.id, for: undefined })}
          >
            <span className="st-icon">
              <Icon name={s.icon} size={22} />
            </span>
            <span className="st-text">
              <strong>{s.label}</strong>
              <span className="st-blurb">{s.blurb}</span>
            </span>
            <span className="st-count">{counts.get(s.id) ?? 0} lines</span>
          </button>
        ))}
      </div>

      {style ? (
        <StyleSection key={style} style={style} entries={entries.filter((e) => e.styles.includes(style))} />
      ) : (
        <a className="card quiz-cta hide-phone" href="#/quiz">
          <span className="st-icon quiz">
            <Icon name="spark" size={22} />
          </span>
          <span className="grow">
            <strong>Not sure which one is you?</strong>
            <span className="muted small block">Answer 11 quick questions and get openings that match how you like to play.</span>
          </span>
          <span className="btn btn-primary btn-sm">Take the quiz</span>
        </a>
      )}
    </div>
  );
}

function StyleSection({ style, entries }: { style: StyleId; entries: Entry[] }) {
  const info = styleInfo(style);
  const look = LOOK[style];
  const route = useRoute();
  const bySlot = (slot: Slot) =>
    entries
      .filter((e) => slotOf(e.opening) === slot)
      .sort((a, b) => Number(b.hasLesson) - Number(a.hasLesson) || a.variation.ratings.difficulty - b.variation.ratings.difficulty);
  const tabs = SLOT_TABS.filter((t) => bySlot(t.slot).length > 0);
  const wanted = route.query.get('for') as Slot | null;
  const slot = tabs.find((t) => t.slot === wanted)?.slot ?? tabs[0]?.slot;
  const list = slot ? bySlot(slot) : [];
  // On a phone the tiles fill the screen – bring the chosen style into view.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia('(max-width: 900px)').matches) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  return (
    <div className="style-section" ref={ref}>
      <section className="style-hero" style={styleVar(style)}>
        <span className="st-icon big">
          <Icon name={info.icon} size={28} />
        </span>
        <div className="sh-text">
          <h2>{info.label}</h2>
          <dl className="sh-facts">
            <div>
              <dt>What it feels like</dt>
              <dd>{look.feel}</dd>
            </div>
            <div>
              <dt>It’s for you if…</dt>
              <dd>{look.forYou}</dd>
            </div>
            {info.masters && (
              <div>
                <dt>Famous players</dt>
                <dd>{info.masters.join(', ')}</dd>
              </div>
            )}
          </dl>
        </div>
      </section>

      {tabs.length > 1 && (
        <div className="seg slot-seg" role="tablist" aria-label="Which side">
          {tabs.map((t) => (
            <button key={t.slot} role="tab" aria-selected={slot === t.slot} className={slot === t.slot ? 'active' : ''} onClick={() => replaceQuery({ for: t.slot })}>
              {t.label} <span className="seg-n">{bySlot(t.slot).length}</span>
            </button>
          ))}
        </div>
      )}
      <p className="muted small slot-hint">
        {slot ? SLOT_LABEL[slot] : ''} · easiest first. Tap one to start its lesson.
      </p>
      <div className="entry-grid">
        {list.map((e) => (
          <EntryCard key={e.opening.id + e.variation.id} e={e} />
        ))}
      </div>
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
