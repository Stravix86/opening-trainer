// Checks every classic game: legal moves, notes and highlights match real moves, opening ids exist.
import { Chess } from 'chess.js';
import { CLASSICS } from '../src/data/classics.ts';
import { OPENINGS } from '../src/data/openings.ts';
let bad = 0;
const ply = (label: string) => {
  const m = /^(\d+)(\.\.\.|\.)(.+)$/.exec(label);
  if (!m) return -1;
  return (+m[1] - 1) * 2 + (m[2] === '...' ? 1 : 0);
};
for (const g of CLASSICS) {
  const c = new Chess();
  const sans = g.moves.split(' ');
  for (const s of sans) {
    try { c.move(s); } catch { console.log(g.id, 'illegal', s); bad++; break; }
  }
  for (const k of [...Object.keys(g.notes), ...(g.brilliant ?? [])]) {
    const p = ply(k);
    const san = k.replace(/^\d+\.(\.\.)?/, '');
    if (sans[p] !== san) { console.log(g.id, 'note mismatch', k, 'actual', sans[p]); bad++; }
  }
  if (g.openingId && !OPENINGS.some((o) => o.id === g.openingId)) { console.log(g.id, 'unknown opening', g.openingId); bad++; }
}
console.log(bad ? `${bad} problems` : `classics OK (${CLASSICS.length})`);
