import { trapsFor, type Trap } from '../data/traps';
import { formatLine, type Side } from '../lib/chess';
import { Icon } from './ui';

/**
 * Traps and common opponent mistakes for an opening: what the opponent plays, and what you win
 * if they do. Split into the ones you can set and the ones to watch out for.
 */
export function IfTheyGoWrong({ openingId, side, compact }: { openingId: string; side: Side; compact?: boolean }) {
  const all = trapsFor(openingId);
  if (!all.length) return null;
  const yours = all.filter((t) => t.trapper === side);
  const theirs = all.filter((t) => t.trapper !== side);
  return (
    <div className={`igw ${compact ? 'compact' : ''}`}>
      {yours.length > 0 && (
        <>
          <p className="igw-head">
            <Icon name="target" size={15} /> When your opponent goes wrong – and what you win
          </p>
          <ul className="igw-list">{yours.map((t) => <Row key={t.id} t={t} />)}</ul>
        </>
      )}
      {theirs.length > 0 && (
        <>
          <p className="igw-head warn">
            <Icon name="alert" size={15} /> Don’t fall for these yourself
          </p>
          <ul className="igw-list">{theirs.map((t) => <Row key={t.id} t={t} />)}</ul>
        </>
      )}
    </div>
  );
}

function Row({ t }: { t: Trap }) {
  const sans = t.moves.split(' ');
  const mate = t.result === 'Checkmate';
  return (
    <li>
      <a href={`#/traps/${t.id}`} className="igw-row">
        <span className={`igw-icon ${mate ? 'mate' : 'win'}`}>
          <Icon name={mate ? 'crown' : 'target'} size={14} />
        </span>
        <span className="grow">
          <strong>{t.name}</strong>
          <span className="muted small block">
            If they play <span className="mono igw-mistake">{formatLine([sans[t.mistake]], t.mistake)}</span> →{' '}
            <span className={`igw-result ${mate ? 'mate' : ''}`}>{t.result.replace(/ \(.*\)$/, '').toLowerCase()}</span>
          </span>
        </span>
        <Icon name="right" size={16} />
      </a>
    </li>
  );
}
