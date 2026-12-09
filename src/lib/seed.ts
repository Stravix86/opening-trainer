import { getLesson } from '../data/lessons';
import { getState, markSeeded, uid, type RepNode, type Repertoire } from './store';
import type { Side } from './chess';

export function chapterLine(openingId: string, chapterId: string) {
  const ch = getLesson(openingId)?.chapters.find((c) => c.id === chapterId);
  if (!ch) return null;
  const sans = ch.steps.map((s) => s.san);
  const comments: Record<number, string> = {};
  ch.steps.forEach((s, i) => s.text && (comments[i] = s.text));
  return { sans, comments, chapter: ch };
}

function buildTree(lines: { sans: string[]; comments?: Record<number, string> }[]): RepNode {
  const root: RepNode = { san: '', children: [] };
  for (const l of lines) {
    let n = root;
    l.sans.forEach((s, i) => {
      let c = n.children.find((x) => x.san === s);
      if (!c) n.children.push((c = { san: s, children: [] }));
      if (l.comments?.[i] && !c.comment) c.comment = l.comments[i];
      n = c;
    });
  }
  return root;
}

function rep(name: string, side: Side, lines: { sans: string[]; comments?: Record<number, string> }[]): Repertoire {
  return { id: uid(), name, side, example: true, root: buildTree(lines), createdAt: Date.now(), updatedAt: Date.now() };
}

const m = (s: string) => ({ sans: s.split(' ') });

/** Create example repertoires on the very first visit so every screen has content. */
export function seedIfNeeded() {
  if (getState().seeded) return;
  const ch = (o: string, c: string) => chapterLine(o, c)!;
  const white = rep('Example: 1.e4 with the Italian', 'w', [
    ch('italian', 'pianissimo'),
    ch('italian', 'giuoco-d4'),
    { ...ch('italian', 'two-knights') },
    m('e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3'),
    m('e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3'),
    m('e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2'),
  ]);
  const black = rep('Example: Caro–Kann vs 1.e4', 'b', [
    ch('caro-kann', 'classical'),
    ch('caro-kann', 'advance-ck'),
    ch('caro-kann', 'exchange-ck'),
  ]);
  markSeeded([white, black]);
}
