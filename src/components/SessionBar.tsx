import type { ReactNode } from 'react';
import { Icon } from './ui';
import { TimerPill } from './TimerPill';

/**
 * The same bar at the top of every learning screen (lessons, training, puzzles, endgames, bot games…):
 * a clear "End session" button, what you're doing, and how far along you are. It stays visible in
 * focus mode, when phones hide the app's own top bar. Your place is saved, so ending is never final.
 */
export function SessionBar({
  title,
  detail,
  onEnd,
  endHref,
  endLabel = 'End session',
  progress,
  children,
}: {
  title: ReactNode;
  detail?: ReactNode;
  onEnd?: () => void;
  endHref?: string;
  endLabel?: string;
  /** 0..1 */
  progress?: number;
  children?: ReactNode;
}) {
  const end = (
    <>
      <Icon name="x" size={15} />
      <span className="ses-end-long">{endLabel}</span>
      <span className="ses-end-short">End</span>
    </>
  );
  return (
    <div className="ses-bar">
      <div className="ses-row">
        {onEnd ? (
          <button className="ses-end" onClick={onEnd} aria-label={endLabel}>
            {end}
          </button>
        ) : (
          <a className="ses-end" href={endHref ?? '#/train'} aria-label={endLabel}>
            {end}
          </a>
        )}
        <span className="ses-title">
          <strong className="clamp-1">{title}</strong>
          {detail && <span className="muted xsmall clamp-1">{detail}</span>}
        </span>
        {children}
        <TimerPill compact />
      </div>
      {progress !== undefined && (
        <div className="ses-progress" aria-hidden>
          <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress))})` }} />
        </div>
      )}
    </div>
  );
}
