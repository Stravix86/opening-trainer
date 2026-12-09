// Tablebase lookups for scripts, cached on disk so repeated checks are fast and polite.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
const FILE = process.env.TB_CACHE ?? `${tmpdir()}/opening-trainer-tbcache.json`;
const cache: Record<string, any> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
let dirty = 0;
export async function tbProbe(fen: string): Promise<any> {
  const key = fen.split(' ').slice(0, 4).join(' ');
  if (cache[key]) return cache[key];
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`, { headers: { 'User-Agent': 'opening-trainer-dev-check' } });
    if (r.status === 429) {
      await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
      continue;
    }
    if (r.status === 400) return { illegal: true, category: 'illegal', moves: [] };
    if (!r.ok) throw new Error('tablebase ' + r.status + ' ' + fen);
    const j = await r.json();
    j.moves = j.moves.map((m: any) => ({ san: m.san, uci: m.uci, category: m.category, dtm: m.dtm, dtz: m.dtz, checkmate: m.checkmate, stalemate: m.stalemate }));
    cache[key] = { category: j.category, dtm: j.dtm, dtz: j.dtz, checkmate: j.checkmate, stalemate: j.stalemate, moves: j.moves };
    if (++dirty % 5 === 0) save();
    return cache[key];
  }
  throw new Error('rate limited');
}
export function save() {
  mkdirSync(FILE.replace(/\/[^/]+$/, ''), { recursive: true });
  writeFileSync(FILE, JSON.stringify(cache));
}
process.on('exit', save);
