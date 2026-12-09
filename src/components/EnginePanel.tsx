import { useEngine, evalPercent, evalWords, formatEval } from '../lib/engine';
import { formatLine, turnOf } from '../lib/chess';
import { Spinner } from './ui';

/** Local Stockfish evaluation: eval bar, verdict and the top 3 lines. */
export function EnginePanel({
  fen,
  enabled,
  plyOffset,
  onPlay,
}: {
  fen: string;
  enabled: boolean;
  plyOffset: number; // ply index of the position, for move numbers
  onPlay?: (san: string) => void;
}) {
  const st = useEngine(fen, enabled);
  if (!enabled) return null;
  const best = st.lines[0];
  const toMove = turnOf(fen);
  return (
    <div className="engine">
      <div className="engine-head">
        <span className={`engine-score ${best && ((best.cp ?? 0) < 0 || (best.mate ?? 0) < 0) ? 'neg' : ''}`}>{formatEval(best)}</span>
        <div className="engine-bar" aria-hidden>
          <span style={{ transform: `scaleX(${evalPercent(best) / 100})` }} />
        </div>
        <span className="muted small engine-meta">
          {st.status === 'error' ? (
            'Engine unavailable'
          ) : st.status === 'loading' ? (
            <>
              <Spinner /> Starting engine…
            </>
          ) : (
            <>
              Stockfish · depth {st.depth}
              {st.status === 'thinking' && '…'}
            </>
          )}
        </span>
      </div>
      {best && <div className="small strong engine-words">{evalWords(best)}</div>}
      {st.status === 'error' && <p className="muted small">The engine could not start in this browser. Everything else still works.</p>}
      <ol className="engine-lines">
        {st.lines.map((l, i) =>
          l.pv.length ? (
            <li key={i}>
              <span className="mono engine-eval">{formatEval(l)}</span>
              <button className="linkish mono" onClick={() => onPlay?.(l.pv[0])} title="Play the first move">
                {formatLine(l.pv.slice(0, 8), plyOffset + (toMove === 'b' && plyOffset % 2 === 0 ? 1 : 0))}
              </button>
            </li>
          ) : null,
        )}
      </ol>
      <p className="muted xsmall">Runs on your device (Stockfish 19 lite). Use it to check ideas – opening choices are about plans and comfort too, not just the number.</p>
    </div>
  );
}
