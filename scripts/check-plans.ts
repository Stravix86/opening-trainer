import { Chess } from 'chess.js';
import { LESSONS } from '../src/data/lessons.ts';
import { planMarks } from '../src/lib/planArrows.ts';
let total = 0, none = 0, arrows = 0;
const verbose = process.argv[2] === 'v';
for (const l of LESSONS) for (const ch of l.chapters) {
  const c = new Chess();
  for (const s of ch.steps) c.move(s.san);
  for (const side of ['w', 'b'] as const) for (const p of ch.plans[side === 'w' ? 'white' : 'black']) {
    total++;
    const m = planMarks(c.fen(), side, p);
    if (!m.length) none++;
    if (m.some((x) => x.dest)) arrows++;
    if (verbose) console.log(`${l.openingId}/${ch.id} ${side} | ${p} => ${m.map((x) => x.dest ? (x.opp ? '!' : '') + x.orig + x.dest : '(' + x.orig + ')').join(' ') || '—'}`);
  }
}
console.log({ total, none, withArrow: arrows });
