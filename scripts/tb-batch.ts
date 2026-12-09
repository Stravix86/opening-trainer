// node scripts/tb-batch.ts file  — lines: id | fen | moves   (prints verdict after each move)
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { tbProbe } from './tb-cache.ts';
const rows = readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
for (const row of rows) {
  const [id, fen, moves = ''] = row.split('|').map((x) => x.trim());
  let c: Chess;
  try { c = new Chess(fen); } catch (e) { console.log(id, 'BAD FEN', String(e)); continue; }
  const pc = fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
  if (pc > 7) { console.log(id, `(${pc} pieces – not in tablebase)`); continue; }
  const r0 = await tbProbe(c.fen());
  let out = `${id}: ${c.turn()} ${r0.category}${r0.dtm ? ' m' + r0.dtm : ''} best[${r0.moves.slice(0, 4).map((m: any) => m.san + ':' + m.category[0] + (m.dtm ?? '')).join(' ')}]`;
  for (const san of moves.split(/\s+/).filter(Boolean)) {
    const mover = c.turn();
    try { c.move(san); } catch { out += `\n   ILLEGAL ${san}; legal: ${c.moves().join(' ')}`; break; }
    if (c.isCheckmate()) { out += `\n   ${san} #`; break; }
    if (c.isStalemate()) { out += `\n   ${san} STALEMATE`; break; }
    if (c.isInsufficientMaterial()) { out += `\n   ${san} insufficient`; break; }
    const r = await tbProbe(c.fen());
    const moverRes = r.category === 'win' ? 'LOSS' : r.category === 'loss' ? 'win' : r.category;
    const flag = '';
    out += `\n   ${mover}:${san} -> mover ${moverRes}${r.dtm ? ' m' + Math.abs(r.dtm) : ''} | next best[${r.moves.slice(0, 4).map((m: any) => m.san + ':' + m.category[0] + (m.dtm ?? '')).join(' ')}]${flag}`;
  }
  console.log(out);
}
