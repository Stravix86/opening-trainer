// node scripts/tb-auto.ts "<fen>" "<learner moves, '*' = tablebase best>" [learnerSide]
// Opponent replies are the tablebase's best defence. Prints the line + verdict after each ply.
import { Chess } from 'chess.js';
import { tbProbe } from './tb-cache.ts';
const [fen, movesArg = '', sideArg] = process.argv.slice(2);
const c = new Chess(fen);
const learner = (sideArg as 'w' | 'b') ?? c.turn();
const want = process.argv[5] ?? '';
const queue = movesArg.split(/\s+/).filter(Boolean);
const san: string[] = [];
const fmt = (r: any) => r.moves.slice(0, 5).map((m: any) => `${m.san}:${m.category[0]}${m.dtm ?? ''}`).join(' ');
let r = await tbProbe(c.fen());
console.log(`start ${c.turn()} ${r.category} dtm ${r.dtm} | ${fmt(r)}`);
let guard = 0;
while (guard++ < 200) {
  if (c.isGameOver()) { console.log('GAME OVER', c.isCheckmate() ? 'mate' : 'draw'); break; }
  let mv: string;
  if (c.turn() === learner) {
    if (!queue.length) break;
    mv = queue.shift()!;
    if (mv === '*') mv = r.moves[0].san;
  } else {
    if (!queue.length) break;
    mv = r.moves[0].san;
    if (queue[0]?.startsWith('!')) mv = queue.shift()!.slice(1); // forced opponent move
  }
  const mover = c.turn();
  try { c.move(mv); } catch { console.log('ILLEGAL', mv, c.moves().join(' ')); break; }
  san.push(mv);
  if (c.isGameOver()) { console.log(`${mover} ${mv} -> ${c.isCheckmate() ? 'MATE' : 'DRAW (game over)'}`); break; }
  r = await tbProbe(c.fen());
  const res = r.category === 'win' ? 'LOSS' : r.category === 'loss' ? 'win' : r.category;
  console.log(`${mover === learner ? 'L' : 'o'} ${mv.padEnd(7)} mover:${res}${r.dtm ? ' m' + Math.abs(r.dtm) : ''} | ${fmt(r)}`);
}
console.log('LINE:', san.join(' '));
console.log('FEN:', c.fen());
