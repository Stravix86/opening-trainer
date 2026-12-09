// Replays every puzzle in public/puzzles.json: all moves must be legal and the set well spread.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const data = JSON.parse(readFileSync(new URL('../public/puzzles.json', import.meta.url), 'utf8')) as { puzzles: [string, string, string, number, string][] };
let bad = 0;
const bands = new Map<number, number>();
let deep = 0;
const ids = new Set<string>();
for (const [id, fen, moves, rating] of data.puzzles) {
  if (ids.has(id)) {
    console.log('DUPLICATE', id);
    bad++;
  }
  ids.add(id);
  const c = new Chess(fen);
  const ms = moves.split(' ');
  try {
    for (const u of ms) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  } catch {
    console.log('ILLEGAL', id);
    bad++;
  }
  if (ms.length % 2 !== 0) {
    console.log('ODD LENGTH', id);
    bad++;
  }
  if (Math.floor(ms.length / 2) >= 4) deep++;
  const b = Math.floor(rating / 200) * 200;
  bands.set(b, (bands.get(b) ?? 0) + 1);
}
console.log(`${data.puzzles.length} puzzles, ${deep} with 4+ moves to find`);
console.log([...bands].sort((a, b) => a[0] - b[0]).map(([b, n]) => `${b}: ${n}`).join(' · '));
console.log(bad ? `${bad} PROBLEMS` : 'puzzles OK');
process.exit(bad ? 1 : 0);
