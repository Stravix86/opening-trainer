// Checks every trap: legal moves, mates end in checkmate, the mistake is the victim's move, notes on real plies.
import { Chess } from 'chess.js';
import { TRAPS } from '../src/data/traps.ts';
import { OPENINGS } from '../src/data/openings.ts';

let bad = 0;
const fail = (m: string) => (bad++, console.log('FAIL', m));
const ids = new Set<string>();
const opening = new Set(OPENINGS.map((o) => o.id));
for (const t of TRAPS) {
  if (ids.has(t.id)) fail(`duplicate ${t.id}`);
  ids.add(t.id);
  for (const o of [t.openingId, ...(t.also ?? [])]) if (o && !opening.has(o)) fail(`${t.id}: unknown opening ${o}`);
  const sans = t.moves.split(' ');
  const c = new Chess();
  let ok = true;
  for (const [i, s] of sans.entries()) {
    try {
      c.move(s);
    } catch {
      fail(`${t.id}: illegal ${s} at ply ${i}`);
      ok = false;
      break;
    }
  }
  if (ok && t.result === 'Checkmate' && !c.isCheckmate()) fail(`${t.id}: result is Checkmate but the line doesn't end in mate`);
  if (ok && t.result !== 'Checkmate' && c.isCheckmate()) fail(`${t.id}: ends in mate but result is "${t.result}"`);
  const victim = t.trapper === 'w' ? 1 : 0;
  if (t.mistake % 2 !== victim || t.mistake >= sans.length) fail(`${t.id}: mistake ply ${t.mistake} is not a ${t.trapper === 'w' ? 'Black' : 'White'} move`);
  for (const k of Object.keys(t.notes)) if (+k >= sans.length) fail(`${t.id}: note on ply ${k} past the end`);
  if (!t.payoff) fail(`${t.id}: no payoff`);
}
console.log(bad ? `${bad} problems` : `traps OK (${TRAPS.length})`);
