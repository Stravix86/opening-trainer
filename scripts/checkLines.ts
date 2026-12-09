// Checks src/data/lines4.ts: legal lines, notes on real moves, starts from the opening, unique ids.
import { Chess } from 'chess.js';
import { LINES4, plyOfLabel } from '../src/data/lines4.ts';
import { OPENINGS } from '../src/data/openings.ts';

let bad = 0;
const fail = (m: string) => (bad++, console.log('FAIL', m));
const ids = new Set<string>();
for (const o of OPENINGS) for (const v of o.variations) {
  if (ids.has(v.id)) fail(`duplicate id ${v.id}`);
  ids.add(v.id);
}
for (const e of LINES4) {
  const o = OPENINGS.find((x) => x.id === e.o);
  if (!o) { fail(`${e.id}: no opening ${e.o}`); continue; }
  const sans = e.line.split(' ');
  if (!e.line.startsWith(o.moves)) fail(`${e.id}: does not start with ${o.id} moves (${o.moves})`);
  const c = new Chess();
  for (const [i, s] of sans.entries()) {
    try { c.move(s); } catch { fail(`${e.id}: illegal ${s} at ply ${i}`); break; }
  }
  for (const k of Object.keys(e.notes)) {
    const p = plyOfLabel(k);
    const san = k.replace(/^\d+\.(\.\.)?/, '');
    if (p < 0 || sans[p] !== san) fail(`${e.id}: note ${k} but ply ${p} is ${sans[p]}`);
  }
}
console.log(bad ? `${bad} problems` : `lines4 OK (${LINES4.length} lines)`);
