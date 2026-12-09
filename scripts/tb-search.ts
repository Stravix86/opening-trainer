// Search helper for finding instructive positions. Usage: node scripts/tb-search.ts <mode>
import { Chess } from 'chess.js';
import { tbProbe } from './tb-cache.ts';
const FILES = 'abcdefgh';
const sq = (f: number, r: number) => FILES[f] + (r + 1);
function place(pieces: Record<string, string>, turn: 'w' | 'b') {
  const board: string[][] = Array.from({ length: 8 }, () => Array(8).fill(''));
  for (const [s, p] of Object.entries(pieces)) board[8 - +s[1]][FILES.indexOf(s[0])] = p;
  const rows = board.map((r) => {
    let out = '', e = 0;
    for (const c of r) { if (!c) e++; else { if (e) out += e; e = 0; out += c; } }
    return out + (e ? e : '');
  });
  return `${rows.join('/')} ${turn} - - 0 1`;
}
const mode = process.argv[2];
const adj = (a: string, b: string) => Math.abs(FILES.indexOf(a[0]) - FILES.indexOf(b[0])) <= 1 && Math.abs(+a[1] - +b[1]) <= 1;

if (mode === 'tri') {
  // structure: W pawns c4 d5, B pawn c5 – look for wins whose best line is a king triangle
  const pawns = { c4: 'P', d5: 'P', c5: 'p' } as Record<string, string>;
  const wks = ['d3', 'e3', 'e4', 'f4', 'f5', 'e5', 'd4', 'f3', 'b3', 'c3', 'b5', 'b4'];
  const bks = ['d6', 'd7', 'c7', 'e7', 'e6', 'b6', 'c6', 'b7'];
  for (const wk of wks) for (const bk of bks) {
    if (adj(wk, bk) || pawns[wk] || pawns[bk]) continue;
    const fen = place({ ...pawns, [wk]: 'K', [bk]: 'k' }, 'w');
    try { new Chess(fen); } catch { continue; }
    const r = await tbProbe(fen);
    if (r.illegal || r.category !== 'win') continue;
    const wins = r.moves.filter((m: any) => m.category === 'loss');
    if (wins.length > 2) continue;
    // follow best play 6 plies
    const c = new Chess(fen); const line: string[] = [];
    for (let i = 0; i < 6; i++) { const rr = await tbProbe(c.fen()); if (!rr.moves?.length) break; const m = rr.moves[0]; c.move(m.san); line.push(m.san); }
    const back = c.fen().split(' ')[0] === fen.split(' ')[0];
    console.log(`${back ? 'TRIANGLE ' : ''}${fen} dtm ${r.dtm} winning: ${wins.map((m: any) => m.san).join(',')} line: ${line.join(' ')}`);
  }
}
if (mode === 'shoulder') {
  const pawns = { a4: 'P', h5: 'p' } as Record<string, string>;
  const wks = ['c3', 'd3', 'e3', 'd4', 'e4', 'f4', 'e5', 'd5', 'f3'];
  const bks = ['c5', 'c6', 'd6', 'e6', 'f6', 'g6', 'd7', 'e7', 'f5', 'b6', 'g5'];
  for (const wk of wks) for (const bk of bks) {
    if (adj(wk, bk)) continue;
    const fen = place({ ...pawns, [wk]: 'K', [bk]: 'k' }, 'w');
    try { new Chess(fen); } catch { continue; }
    const r = await tbProbe(fen);
    if (r.illegal || r.category !== 'win') continue;
    const wins = r.moves.filter((m: any) => m.category === 'loss');
    if (wins.length === 1 && wins[0].san.startsWith('K')) console.log(`${fen} only ${wins[0].san} wins (dtm ${r.dtm})`);
  }
}
if (mode === 'tri2') {
  const structs: Record<string, string>[] = [
    { c5: 'P', d4: 'P', d5: 'p' },
    { e5: 'P', d4: 'P', d5: 'p' },
    { b5: 'P', c4: 'P', c5: 'p' },
    { d5: 'P', e4: 'P', e5: 'p' },
  ];
  const all: string[] = [];
  for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) all.push(sq(f, r));
  for (const pawns of structs) {
    let n = 0, wins = 0;
    for (const wk of all) for (const bk of all) {
      if (wk === bk || adj(wk, bk) || pawns[wk] || pawns[bk]) continue;
      const fr = (s: string) => +s[1];
      if (fr(wk) < 3 || fr(wk) > 7 || fr(bk) < 4) continue; // keep it local
      const fen = place({ ...pawns, [wk]: 'K', [bk]: 'k' }, 'w');
      try { new Chess(fen); } catch { continue; }
      const fenB = fen.replace(' w ', ' b ');
      const r = await tbProbe(fen); n++;
      if (r.illegal) continue;
      let rb: any; try { new Chess(fenB); rb = await tbProbe(fenB); } catch { continue; }
      if (rb.illegal) continue;
      // mutual zugzwang: W to move draws, B to move loses
      if (r.category === 'draw' && rb.category === 'loss') console.log('MZ', fen);
      if (r.category === 'win') wins++;
    }
    console.log('struct', JSON.stringify(pawns), 'probed', n, 'white-to-move wins', wins);
  }
}
if (mode === 'seventh') {
  // R+P vs R: find positions where the only winning move puts the rook on the 7th rank (cutting the king on the 8th)
  const out: string[] = [];
  const pawnSqs = ['b5', 'c5', 'd5', 'b4', 'c4', 'g5', 'f5'];
  const wkSqs = ['c4', 'd4', 'e4', 'c3', 'd3', 'e3', 'f4', 'f3', 'g4', 'g3'];
  const bkSqs = ['d8', 'e8', 'f8', 'g8', 'c8', 'b8'];
  const wrSqs = ['h1', 'a1', 'h2', 'a2', 'h3'];
  const brSqs = ['a6', 'h6', 'a5', 'h5', 'a3', 'h3', 'b1', 'g1'];
  let n = 0;
  for (const p of pawnSqs) for (const wk of wkSqs) for (const bk of bkSqs) for (const wr of wrSqs) for (const br of brSqs) {
    const s = new Set([p, wk, bk, wr, br]); if (s.size < 5 || adj(wk, bk)) continue;
    if (Math.random() > 0.04) continue;
    const fen = place({ [p]: 'P', [wk]: 'K', [bk]: 'k', [wr]: 'R', [br]: 'r' }, 'w');
    try { new Chess(fen); } catch { continue; }
    const r = await tbProbe(fen); n++;
    if (r.illegal || r.category !== 'win') continue;
    const wins = r.moves.filter((m: any) => m.category === 'loss');
    if (wins.length === 1 && wins[0].san.startsWith('R') && wins[0].uci.endsWith('7')) console.log('SEVENTH', fen, wins[0].san);
  }
  console.log('probed', n);
}
