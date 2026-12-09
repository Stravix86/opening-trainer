// Dumps every endgame lesson move with tablebase facts, to help write explanations.
// node scripts/eg-dump.ts [topicId] > out.txt
import { Chess } from 'chess.js';
import { PAWN_TOPICS } from '../src/data/endgames/pawn.ts';
import { MATE_TOPICS, MINOR_TOPICS, PRINCIPLE_TOPICS, QUEEN_TOPICS, ROOK_TOPICS } from '../src/data/endgames/pieces.ts';
import { tbProbe } from './tb-cache.ts';

const topics = [...MATE_TOPICS, ...PRINCIPLE_TOPICS, ...PAWN_TOPICS, ...ROOK_TOPICS, ...MINOR_TOPICS, ...QUEEN_TOPICS];
const only = process.argv[2];
const inv: Record<string, string> = { win: 'loss', loss: 'win', draw: 'draw', 'cursed-win': 'blessed-loss', 'blessed-loss': 'cursed-win', 'maybe-win': 'maybe-loss', 'maybe-loss': 'maybe-win' };
const pieces = (fen: string) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length;
const simple = (c: string) => (c === 'cursed-win' || c === 'maybe-win' ? 'win' : c === 'blessed-loss' || c === 'maybe-loss' ? 'loss' : c);

for (const t of topics) {
  if (only && t.id !== only) continue;
  console.log(`\n### ${t.id} – ${t.title}`);
  for (const s of t.sections) {
    const c = new Chess(s.fen);
    const learner = s.learner ?? c.turn();
    console.log(`\n## ${t.id}:${s.id} – ${s.title} | learner ${learner} | goal ${s.goal}\nINTRO: ${s.intro}`);
    for (let i = 0; i < s.steps.length; i++) {
      const st = s.steps[i];
      const fen = c.fen();
      const mover = c.turn();
      const who = mover === learner ? 'YOU' : 'OPP';
      let tb = '';
      if (pieces(fen) <= 7) {
        try {
          const r = await tbProbe(fen);
          const res = (m: any) => simple(inv[m.category] ?? m.category);
          const pos = simple(r.category);
          const good = r.moves.filter((m: any) => res(m) === pos).map((m: any) => m.san);
          const bad = r.moves.filter((m: any) => res(m) !== pos).map((m: any) => `${m.san}→${res(m)}`);
          const me = r.moves.find((m: any) => m.san === st.san);
          tb = ` | pos ${pos}${me ? ` dtz ${me.dtz}` : ''} | keeps: ${good.join(' ')}${bad.length ? ` | fails: ${bad.slice(0, 8).join(' ')}` : ''}`;
        } catch (e) {
          tb = ' | tb error';
        }
      }
      console.log(`[${i}] ${who} ${st.san}  (fen ${fen})${tb}`);
      if (st.hint) console.log(`     hint: ${st.hint}`);
      if (st.text) console.log(`     text: ${st.text}`);
      if (st.wrong) console.log(`     wrong: ${JSON.stringify(st.wrong)}`);
      if (st.also) console.log(`     also: ${st.also.join(' ')}`);
      c.move(st.san);
    }
    if (s.outro) console.log(`OUTRO: ${s.outro}`);
  }
}
