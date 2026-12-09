// Checks every lesson and variation line against the Lichess Masters database and
// reports moves that are rarely played there – lines a learner would almost never meet.
// Usage: node scripts/check-popularity.ts [minShare=0.05]
// Results are cached on disk (POP_CACHE or tmpdir) so re-runs are fast and polite.
import { Chess } from 'chess.js';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { LESSONS } from '../src/data/lessons.ts';
import { OPENINGS } from '../src/data/openings.ts';

const FILE = process.env.POP_CACHE ?? `${tmpdir()}/opening-trainer-popcache.json`;
const cache: Record<string, { total: number; moves: Record<string, number> }> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const save = () => writeFileSync(FILE, JSON.stringify(cache));
process.on('exit', save);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MIN = Number(process.argv[2] ?? 0.05);

async function masters(fen: string) {
  const key = fen.split(' ').slice(0, 4).join(' ');
  if (cache[key]) return cache[key];
  for (let i = 0; i < 8; i++) {
    const r = await fetch(`https://explorer.lichess.ovh/masters?moves=30&topGames=0&fen=${encodeURIComponent(fen)}`, { headers: { 'User-Agent': 'opening-trainer-dev-check' } });
    if (r.status === 429) { await sleep(61_000); continue; }
    if (!r.ok) throw new Error(`masters ${r.status}`);
    const j: any = await r.json();
    const moves: Record<string, number> = {};
    for (const m of j.moves) moves[m.san] = m.white + m.draws + m.black;
    cache[key] = { total: j.white + j.draws + j.black, moves };
    if (Object.keys(cache).length % 20 === 0) save();
    await sleep(1100);
    return cache[key];
  }
  throw new Error('rate limited');
}

type Line = { label: string; sans: string[]; side: 'w' | 'b' };
const lines: Line[] = [];
for (const o of OPENINGS) for (const v of o.variations) lines.push({ label: `${o.id} / variation ${v.id}`, sans: v.moves.split(' '), side: o.side });
for (const l of LESSONS) {
  const o = OPENINGS.find((x) => x.id === l.openingId)!;
  for (const c of l.chapters) lines.push({ label: `${l.openingId} / lesson ${c.id}`, sans: c.steps.map((s) => s.san), side: o.side });
}

let flagged = 0;
for (const ln of lines) {
  const c = new Chess();
  const notes: string[] = [];
  let reach = 1; // chance the opponent's moves follow this line, in master games
  for (let i = 0; i < ln.sans.length; i++) {
    const st = await masters(c.fen());
    if (st.total < 30) break; // out of the database's reliable range
    const san = c.move(ln.sans[i]).san;
    const n = st.moves[san] ?? 0;
    const share = n / st.total;
    const mover = i % 2 === 0 ? 'w' : 'b';
    const theirs = mover !== ln.side;
    if (theirs) reach *= share;
    if (share < MIN) notes.push(`  ply ${i + 1} ${theirs ? 'OPPONENT' : 'own'} ${san}: ${(share * 100).toFixed(1)}% of ${st.total} (top: ${Object.entries(st.moves).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, k]) => `${s} ${((k / st.total) * 100).toFixed(0)}%`).join(', ')})`);
  }
  if (notes.length) {
    flagged++;
    console.log(`${ln.label}  [reach ${(reach * 100).toFixed(1)}%]`);
    notes.forEach((n) => console.log(n));
  }
}
console.log(`${lines.length} lines checked, ${flagged} with rare moves (< ${MIN * 100}%)`);
