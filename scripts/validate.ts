import { Chess } from 'chess.js';
import { LESSONS } from '../src/data/lessons.ts';
import { OPENINGS } from '../src/data/openings.ts';
import { SOURCES } from '../src/data/sources.ts';
let errors = 0;
const err = (m: string) => { errors++; console.log('ERR', m); };
const play = (sans: string[], label: string) => { const c = new Chess(); sans.forEach((s, i) => { try { c.move(s); } catch { err(`${label}: illegal ${s} at ply ${i}`); throw 0; } }); return c; };
for (const o of OPENINGS) {
  try { play(o.moves.split(' '), o.id); } catch {}
  o.sources.forEach(s => SOURCES[s] || err(`${o.id} source ${s}`));
  const lesson = LESSONS.find(l => l.openingId === o.id);
  if (!lesson) err(`no lesson ${o.id}`);
  for (const v of o.variations) {
    try { play(v.moves.split(' '), `${o.id}/${v.id}`); } catch {}
    if (!v.moves.startsWith(o.moves)) console.log('NOTE', v.id, 'does not start with the opening base moves');
    if (v.chapter && !lesson?.chapters.find(c => c.id === v.chapter)) err(`${v.id} chapter ${v.chapter} missing`);
    if (v.chapter) { const ch = lesson!.chapters.find(c => c.id === v.chapter)!; const line = ch.steps.map(s=>s.san).join(' '); if (!line.startsWith(v.moves)) console.log('NOTE', v.id, 'chapter line does not contain variation moves'); }
  }
}
for (const l of LESSONS) for (const ch of l.chapters) {
  const sans = ch.steps.map(s => s.san);
  try {
    const c = new Chess();
    ch.steps.forEach((s, i) => {
      try { c.move(s.san); } catch { err(`${l.openingId}/${ch.id}: illegal ${s.san} at ply ${i}`); throw 0; }
      for (const tok of (s.shapes ?? '').split(/\s+/).filter(Boolean)) if (!/^[GRBY]?([a-h][1-8]){1,2}$/.test(tok)) err(`${ch.id} bad shape ${tok}`);
    });
  } catch {}
  ch.sources.forEach(s => SOURCES[s] || err(`${ch.id} source ${s}`));
  if ((ch.skip ?? 0) >= sans.length) err(`${ch.id} skip too big`);
  const side = OPENINGS.find(o => o.id === l.openingId)!.side;
  const texts = ch.steps.filter(s => s.text).length;
  console.log(`${l.openingId}/${ch.id}: ${sans.length} plies, ${texts} notes, side ${side}`);
}
console.log(errors ? `${errors} errors` : 'ALL OK');
// Free courses: ids look like Lichess study ids and link to real openings.
import { COURSES } from '../src/data/courses.ts';
{
  let bad = 0;
  for (const c of COURSES) {
    if (!/^[A-Za-z0-9]{8}$/.test(c.id)) { bad++; console.log('ERR course id', c.id); }
    for (const o of c.openings) if (!OPENINGS.find((x) => x.id === o)) { bad++; console.log('ERR course', c.id, 'unknown opening', o); }
  }
  console.log(bad ? `${bad} course errors` : `courses OK (${COURSES.length})`);
}
