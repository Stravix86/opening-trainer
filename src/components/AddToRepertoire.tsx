import { useState } from 'react';
import { formatLine, sideName, type Side } from '../lib/chess';
import { addLine, createRepertoire, storedPrefix, useStore } from '../lib/store';
import { href, movesParam } from '../lib/router';
import { Button, Modal, SideBadge, toast } from './ui';

export function AddToRepertoireDialog({
  line,
  side,
  suggestedName,
  comments,
  extraLines,
  onClose,
  openAt,
}: {
  line: string[];
  extraLines?: string[][];
  side: Side;
  suggestedName?: string;
  comments?: Record<number, string>;
  onClose: () => void;
  /** Open the repertoire editor at this position after saving ("Edit in my repertoire"). */
  openAt?: string[];
}) {
  const reps = useStore((s) => s.repertoires);
  const [chosenSide, setChosenSide] = useState<Side>(side);
  const matching = reps.filter((r) => r.side === chosenSide);
  // Prefer a repertoire that already shares the start of this line.
  const best = [...matching].sort((a, b) => storedPrefix(b.root, line) - storedPrefix(a.root, line))[0];
  const [target, setTarget] = useState<string>(
    // Otherwise a line from a named opening starts its own repertoire; anything else goes to the first one.
    best && storedPrefix(best.root, line) > 0 ? best.id : suggestedName ? 'new' : (matching[0]?.id ?? 'new'),
  );
  const [name, setName] = useState(suggestedName ?? `My ${sideName(side)} repertoire`);

  const effectiveTarget = target !== 'new' && !matching.some((r) => r.id === target) ? matching[0]?.id ?? 'new' : target;

  const save = () => {
    let repId = effectiveTarget;
    let repName = '';
    if (repId === 'new') {
      const r = createRepertoire(name, chosenSide);
      repId = r.id;
      repName = r.name;
    } else repName = reps.find((r) => r.id === repId)?.name ?? '';
    let added = addLine(repId, line, comments);
    for (const l of extraLines ?? []) added += addLine(repId, l);
    const editHref = href(`/repertoire/${repId}`, { line: movesParam(openAt ?? line) });
    toast(added ? `Added ${added} move${added > 1 ? 's' : ''} to “${repName}”` : `“${repName}” already contains this line`, {
      action: openAt ? undefined : { label: 'Edit it', href: editHref },
    });
    onClose();
    if (openAt) location.hash = editHref;
  };

  return (
    <Modal
      title={extraLines?.length ? `Add ${extraLines.length + 1} lines to repertoire` : 'Add line to repertoire'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" icon="plus" onClick={save} disabled={effectiveTarget === 'new' && !name.trim()}>
            {extraLines?.length ? 'Add lines' : 'Add line'}
          </Button>
        </>
      }
    >
      <div className="line-preview">{formatLine(line)}</div>
      {!!extraLines?.length && (
        <p className="muted small">
          + {extraLines.length} more line{extraLines.length > 1 ? 's' : ''} for your opponent’s other replies.
        </p>
      )}
      <div className="field">
        <label>Play this line as</label>
        <div className="seg">
          {(['w', 'b'] as Side[]).map((s) => (
            <button key={s} className={chosenSide === s ? 'active' : ''} onClick={() => setChosenSide(s)}>
              <SideBadge side={s} />
            </button>
          ))}
        </div>
        {chosenSide !== side && (
          <p className="muted small">
            Heads-up: this line is usually played from {sideName(side)}’s side. You’ll be quizzed on {sideName(chosenSide)}’s moves.
          </p>
        )}
      </div>
      <div className="field">
        <label>Repertoire</label>
        <div className="radio-list">
          {matching.map((r) => {
            const pre = storedPrefix(r.root, line);
            return (
              <label key={r.id} className={`radio-row ${effectiveTarget === r.id ? 'checked' : ''}`}>
                <input type="radio" name="rep" checked={effectiveTarget === r.id} onChange={() => setTarget(r.id)} />
                <span className="grow">{r.name}</span>
                <span className="muted small">
                  {pre === line.length ? 'Already contains this line' : pre > 0 ? `Adds ${line.length - pre} new moves` : 'New branch'}
                </span>
              </label>
            );
          })}
          <label className={`radio-row ${effectiveTarget === 'new' ? 'checked' : ''}`}>
            <input type="radio" name="rep" checked={effectiveTarget === 'new'} onChange={() => setTarget('new')} />
            <span className="grow">Create a new repertoire</span>
          </label>
          {effectiveTarget === 'new' && (
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Repertoire name"
              aria-label="New repertoire name"
              onKeyDown={(e) => e.key === 'Enter' && save()}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
