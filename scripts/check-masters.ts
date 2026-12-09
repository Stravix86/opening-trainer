import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';
const file = process.argv[2];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function games(fen: string): Promise<number> {
  for (let t = 0; t < 4; t++) {
    const r = await fetch(`https://explorer.lichess.ovh/masters?moves=0&topGames=0&fen=${encodeURIComponent(fen)}`, { headers: { 'User-Agent': 'opening-trainer-dev-check' } });
    if (r.status === 429) { await sleep(60000); continue; }
    const j = await r.json();
    return j.white + j.draws + j.black;
  }
  return -1;
}
for (const row of readFileSync(file, 'utf8').trim().split('\n')) {
  const [id, line] = row.split('|');
  const sans = line.trim().split(/\s+/);
  const c = new Chess();
  const fens: string[] = [];
  let bad = '';
  for (const [i, s] of sans.entries()) { try { c.move(s); fens.push(c.fen()); } catch { bad = `ILLEGAL ${s} at ${i}`; break; } }
  if (bad) { console.log(id, bad); continue; }
  const end = await games(fens[fens.length - 1]);
  await sleep(700);
  if (end > 0) { console.log(id, 'OK', end, 'games at end'); continue; }
  // find the first ply with zero games
  let lo = 0, hi = fens.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; const g = await games(fens[mid]); await sleep(700); if (g > 0) lo = mid + 1; else hi = mid; }
  console.log(id, 'ZERO from ply', lo, sans.slice(0, lo + 1).join(' '));
}
