// Usage: node scripts/tb-line.ts "<fen>" "move move move"
// Prints the tablebase verdict after every move and the best alternatives.
import { Chess } from 'chess.js';
import { tbProbe } from './tb-cache.ts';

const [fen, line = ''] = process.argv.slice(2);
const c = new Chess(fen);
const show = async (label: string) => {
  const r = await tbProbe(c.fen());
  const side = c.turn() === 'w' ? 'White' : 'Black';
  const best = r.moves.slice(0, 5).map((m) => `${m.san}(${m.category}${m.dtm != null ? ' m' + m.dtm : ''}${m.dtz != null ? ' z' + m.dtz : ''})`).join(' ');
  console.log(`${label.padEnd(10)} ${side} to move: ${r.category}${r.dtm != null ? ' dtm ' + r.dtm : ''}  | best: ${best}`);
};
await show('start');
for (const san of line.split(/\s+/).filter(Boolean)) {
  try {
    c.move(san);
  } catch {
    console.log('ILLEGAL', san, 'legal:', c.moves().join(' '));
    process.exit(1);
  }
  if (c.isGameOver()) {
    console.log(`${san.padEnd(10)} ${c.isCheckmate() ? 'CHECKMATE' : c.isStalemate() ? 'STALEMATE' : 'GAME OVER'}`);
    break;
  }
  await show(san);
}
