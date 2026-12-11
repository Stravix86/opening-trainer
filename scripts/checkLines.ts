// Checks src/data/lines4.ts and lines5.ts: legal lines, notes on real moves, starts from the opening, unique ids.
import { Chess } from 'chess.js';
import { LINES4, plyOfLabel } from '../src/data/lines4.ts';
import { CHAPTERS5 } from '../src/data/lines5.ts';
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
for (const e of CHAPTERS5) {
  const v = OPENINGS.find((x) => x.id === e.o)?.variations.find((x) => x.id === e.v);
  if (!v) { fail(`lines5 ${e.v}: no variation in ${e.o}`); continue; }
  if (!e.line.startsWith(v.moves)) fail(`lines5 ${e.v}: does not start with the variation's moves`);
  const sans = e.line.split(' ');
  const c = new Chess();
  for (const [i, s] of sans.entries()) {
    try { c.move(s); } catch { fail(`lines5 ${e.v}: illegal ${s} at ply ${i}`); break; }
  }
  for (const k of Object.keys(e.notes)) {
    const p = plyOfLabel(k);
    if (p < 0 || sans[p] !== k.replace(/^\d+\.(\.\.)?/, '')) fail(`lines5 ${e.v}: note ${k} but ply ${p} is ${sans[p]}`);
  }
}
for (const o of OPENINGS) for (const v of o.variations) if (!v.chapter) fail(`${o.id}/${v.id}: no lesson chapter`);
console.log(bad ? `${bad} problems` : `lines4 + lines5 OK (${LINES4.length} + ${CHAPTERS5.length} lines, every variation has a chapter)`);
