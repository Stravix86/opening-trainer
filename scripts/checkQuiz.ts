// Every quiz position must be legal and every move option playable in it.
import { Chess } from 'chess.js';
import { POSITIONS, DILEMMAS, SELF, INFO } from '../src/data/quizPool.ts';
let bad = 0;
const ids = new Set<string>();
for (const q of [...POSITIONS, ...DILEMMAS, ...SELF, ...INFO]) {
  if (ids.has(q.id)) { console.log('duplicate id', q.id); bad++; }
  ids.add(q.id);
  for (const o of q.options) for (const k of Object.keys(o.adds)) if (k === 'undefined') { console.log('bad code', q.id, o.label); bad++; }
}
for (const q of POSITIONS) {
  const c = new Chess();
  for (const m of (q.moves ?? '').split(' ').filter(Boolean)) { try { c.move(m); } catch { console.log(q.id, 'illegal line at', m); bad++; } }
  if ((c.turn()) !== q.side) { console.log(q.id, 'wrong side to move'); bad++; }
  for (const o of q.options) {
    const sans = o.label.match(/(?:\d+\.)?(?:\.\.\.)?([KQRBN]?[a-h]?x?[a-h][1-8]|O-O(?:-O)?)\+?/g) ?? [];
    if (!sans.length && !o.label.includes('no idea')) { console.log(q.id, 'no move in', o.label); bad++; }
    for (const raw of sans) {
      const san = raw.replace(/^\d+\./, '').replace(/^\.\.\./, '');
      if (/^\d/.test(raw) && q.moves === '') { const d = new Chess(); try { d.move(san); } catch { console.log(q.id, 'illegal', san); bad++; } continue; }
      const d = new Chess(c.fen());
      try { d.move(san); } catch { console.log(q.id, 'illegal option', san, 'in', o.label); bad++; }
    }
  }
}
console.log(bad ? `${bad} problems` : `quiz OK: ${POSITIONS.length} positions, ${DILEMMAS.length} dilemmas, ${SELF.length} self, ${INFO.length} info`);
