import { parsePgn, treeLines, countNodes, guessStudyName } from '../src/lib/pgn.ts';
const pgn = `[Event "My Study: Italian basics"]
[StudyName "My Study"]
[ChapterName "Italian basics"]
[Orientation "white"]
[Result "*"]

{ Intro to the Italian [%csl Ge4] } 1. e4 e5 2. Nf3 { Attack e5 [%cal Gf3e5,Rf7f5] } 2... Nc6 (2... d6 { Philidor } 3. d4 (3. Bc4 Be7) 3... exd4) 3. Bc4!? Bc5 4. c3 $1 Nf6 5. d3 *

[Event "My Study: Gambit"]
[StudyName "My Study"]
[ChapterName "Gambit"]
[Orientation "black"]

1. e4 e5 2. f4 exf4 3. Qxx9 Nf3 *

[Event "Endgame"]
[FEN "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"]

1. Kd2 Kd5 2. Kd3 *
`;
const chs = parsePgn(pgn);
console.log(guessStudyName(chs));
for (const c of chs) console.log(c.name, c.orientation, c.fen.slice(0,20), countNodes(c.root), treeLines(c.root).map(l=>l.join(' ')), c.errors, JSON.stringify(c.root.children[0]?.children[0]?.children[0] ?? {}).slice(0,160), c.root.comment, c.root.shapes);
