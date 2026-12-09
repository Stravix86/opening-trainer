import { LESSONS } from '../src/data/lessons.ts';
for (const l of LESSONS) for (const ch of l.chapters) console.log(`${ch.id} [${ch.steps.length}]: ${ch.steps.map(s=>s.san).join(' ')}`);
