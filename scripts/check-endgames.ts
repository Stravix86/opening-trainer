// Verifies every endgame lesson against the Lichess tablebase.  node scripts/check-endgames.ts [topicId]
import { Chess } from 'chess.js';
import { PAWN_TOPICS } from '../src/data/endgames/pawn.ts';
import { MATE_TOPICS, MINOR_TOPICS, PRINCIPLE_TOPICS, QUEEN_TOPICS, ROOK_TOPICS } from '../src/data/endgames/pieces.ts';
import { SOURCES } from '../src/data/sources.ts';
import { tbProbe } from './tb-cache.ts';

const topics = [...MATE_TOPICS, ...PRINCIPLE_TOPICS, ...PAWN_TOPICS, ...ROOK_TOPICS, ...MINOR_TOPICS, ...QUEEN_TOPICS];
const only = process.argv[2];
let errors = 0, warns = 0;
const err = (m: string) => { errors++; console.log('ERR ', m); };
const warn = (m: string) => { warns++; console.log('WARN', m); };
const pieces = (fen: string) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length;

/** Result for `side` after the position `c` (side to move = c.turn()). */
async function resultFor(c: Chess, side: 'w' | 'b'): Promise<'win' | 'draw' | 'loss' | 'unknown'> {
  if (c.isCheckmate()) return c.turn() === side ? 'loss' : 'win';
  if (c.isStalemate() || c.isInsufficientMaterial()) return 'draw';
  if (pieces(c.fen()) > 7) return 'unknown';
  const r = await tbProbe(c.fen());
  if (r.illegal) return 'unknown';
  const cat = r.category === 'cursed-win' || r.category === 'blessed-loss' ? 'draw' : r.category;
  const forMover = cat === 'win' ? 'win' : cat === 'loss' ? 'loss' : 'draw';
  if (c.turn() === side) return forMover;
  return forMover === 'win' ? 'loss' : forMover === 'loss' ? 'win' : 'draw';
}
const ok = (res: string, goal: 'win' | 'draw') => (goal === 'win' ? res === 'win' : res === 'draw' || res === 'win');

const ids = new Set<string>();
for (const t of topics) {
  if (only && t.id !== only) continue;
  if (ids.has(t.id)) err(`duplicate topic id ${t.id}`);
  ids.add(t.id);
  t.sources.forEach((s) => SOURCES[s] || err(`${t.id}: unknown source ${s}`));
  for (const s of t.sections) {
    const label = `${t.id}/${s.id}`;
    let c: Chess;
    try { c = new Chess(s.fen); } catch (e) { err(`${label}: bad fen`); continue; }
    const learner = s.learner ?? c.turn();
    const engine = s.verify === 'engine' || pieces(s.fen) > 7;
    if (!engine) {
      const r0 = await resultFor(c, learner);
      if (r0 === 'unknown') err(`${label}: start not in tablebase / illegal`);
      else if (s.goal === 'win' ? r0 !== 'win' : r0 !== 'draw') err(`${label}: start is ${r0} for learner, goal ${s.goal}`);
    }
    let i = 0;
    for (const st of s.steps) {
      const mover = c.turn();
      const before = c.fen();
      const isLearner = mover === learner;
      let m;
      try { m = c.move(st.san); } catch { err(`${label}: step ${i} illegal ${st.san}; legal ${new Chess(before).moves().join(' ')}`); break; }
      if (m.san !== st.san) warn(`${label}: step ${i} SAN ${st.san} is written ${m.san}`);
      if (!engine) {
        const res = await resultFor(c, learner);
        if (isLearner && !ok(res, s.goal)) err(`${label}: learner move ${i} ${st.san} → ${res} (goal ${s.goal})`);
        if (!isLearner && s.goal === 'draw' && res === 'win') warn(`${label}: opponent move ${i} ${st.san} blunders (learner now wins)`);
        if (!isLearner && s.goal === 'win' && res !== 'win') err(`${label}: opponent move ${i} ${st.san} → ${res}`);
        // alternatives
        for (const a of st.also ?? []) {
          const c2 = new Chess(before);
          try { c2.move(a); } catch { err(`${label}: also ${a} illegal at ${i}`); continue; }
          const r2 = await resultFor(c2, learner);
          if (!ok(r2, s.goal)) err(`${label}: also ${a} at ${i} → ${r2}`);
        }
        for (const w of Object.keys(st.wrong ?? {})) {
          const c2 = new Chess(before);
          try { c2.move(w); } catch { err(`${label}: wrong ${w} illegal at ${i}`); continue; }
          const r2 = await resultFor(c2, learner);
          if (ok(r2, s.goal)) warn(`${label}: "wrong" ${w} at ${i} actually keeps the ${s.goal} (${r2})`);
        }
      } else {
        for (const a of [...(st.also ?? []), ...Object.keys(st.wrong ?? {})]) {
          try { new Chess(before).move(a); } catch { err(`${label}: alt ${a} illegal at ${i}`); }
        }
      }
      if (isLearner && !st.hint && i > 0) {/* hint optional */}
      i++;
    }
    if (engine) console.log(`ENG  ${label}: needs engine check – final ${c.fen()}`);
    if (s.learner && s.learner === new Chess(s.fen).turn() && s.learner !== undefined) {/* fine */}
  }
  for (const d of t.drills) {
    const label = `${t.id}/drill:${d.id}`;
    let c: Chess;
    try { c = new Chess(d.fen); } catch { err(`${label}: bad fen`); continue; }
    const r = await tbProbe(c.fen());
    if (r.illegal) { err(`${label}: illegal`); continue; }
    const want = d.goal === 'hold' ? 'draw' : 'win';
    const cat = r.category === 'cursed-win' || r.category === 'blessed-loss' ? 'draw' : r.category;
    if (cat !== want) err(`${label}: start is ${r.category}, drill goal ${d.goal}`);
    if (d.goal === 'mate' && r.dtm && d.moves && Math.ceil(Math.abs(r.dtm) / 2) > d.moves) err(`${label}: mate needs ${Math.ceil(Math.abs(r.dtm) / 2)} moves > limit ${d.moves}`);
    if (d.goal === 'mate' && r.dtm && d.moves) console.log(`INFO ${label}: perfect mate in ${Math.ceil(Math.abs(r.dtm) / 2)}, limit ${d.moves}`);
  }
}
console.log(errors ? `${errors} errors, ${warns} warnings` : `ALL OK (${warns} warnings)`);
process.exit(errors ? 1 : 0);
