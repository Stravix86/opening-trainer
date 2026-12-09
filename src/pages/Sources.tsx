import { getSource } from '../data/sources';
import { Icon } from '../components/ui';

export function SourceList({ ids, compact }: { ids: string[]; compact?: boolean }) {
  return (
    <ul className={`sources ${compact ? 'compact' : ''}`}>
      {ids.map((id) => {
        const s = getSource(id);
        if (!s) return null;
        return (
          <li key={id}>
            <Icon name={s.kind === 'book' ? 'book' : 'external'} size={15} />
            <div>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.title}
                </a>
              ) : (
                <cite>{s.title}</cite>
              )}
              {s.author && <span className="muted"> – {s.author}</span>}
              {s.publisher && <span className="muted">, {s.publisher}</span>}
              {!compact && s.note && <div className="muted small">{s.note}</div>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
