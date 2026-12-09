/**
 * The opening quiz's question pool. Each run draws a mix from it (positions, dilemmas and
 * self-description), shows unseen questions first and shuffles the answers, so repeats are rare.
 *
 * Scores are written compactly: 'ag2 ta1' = aggressive +2, tactical +1. Codes:
 * ga gambit, so solid, ag aggressive, ta tactical, po positional, dy dynamic, ri risky,
 * ra rare lines, sy system, th appetite for theory.
 */
import type { StyleId } from './types';

export type QuizKey = StyleId | 'theory';
export interface QuizOption {
  label: string;
  sub?: string;
  adds: Partial<Record<QuizKey, number>>;
}
export interface QuizQuestion {
  id: string;
  q: string;
  /** say = how you describe yourself; do = what you choose; info = background. */
  kind: 'say' | 'do' | 'info';
  /** A position to show: the board after these moves ('' = the starting position). */
  moves?: string;
  side?: 'w' | 'b';
  options: QuizOption[];
}

const CODES: Record<string, QuizKey> = {
  ga: 'gambit', so: 'solid', ag: 'aggressive', ta: 'tactical', po: 'positional',
  dy: 'dynamic', ri: 'risky', ra: 'rare', sy: 'system', th: 'theory',
};
function adds(s: string): QuizOption['adds'] {
  const out: QuizOption['adds'] = {};
  for (const t of s.split(' ').filter(Boolean)) out[CODES[t.slice(0, 2)]] = Number(t.slice(2));
  return out;
}
type O = [string, string] | [string, string, string];
const opts = (list: O[]): QuizOption[] => list.map((o) => (o.length === 3 ? { label: o[0], sub: o[1], adds: adds(o[2]) } : { label: o[0], adds: adds(o[1]) }));
const say = (id: string, q: string, o: O[]): QuizQuestion => ({ id, q, kind: 'say', options: opts(o) });
const dil = (id: string, q: string, o: O[]): QuizQuestion => ({ id, q, kind: 'do', options: opts(o) });
const pos = (id: string, side: 'w' | 'b', moves: string, q: string, o: O[]): QuizQuestion => ({ id, q, kind: 'do', moves, side, options: opts(o) });

/* ---------- Positions: every option is a sound, playable move ---------- */
export const POSITIONS: QuizQuestion[] = [
  pos('giuoco-check', 'w', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+', 'White to play. Black has just given check. All four moves are playable – which do you choose?', [
    ['Bd2', 'Block, trade bishops, keep the big centre', 'so2 po1'],
    ['Nc3', 'Allow ...Nxe4 and play for the initiative', 'ga2 ta2 th1'],
    ['Nbd2', 'Block with the knight and keep everything on', 'po1 sy1'],
    ['Kf1', 'Step aside – no trades, no gambit', 'ri2 ra2'],
  ]),
  pos('najdorf-6', 'w', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'You’re White against the Najdorf. Pick your sixth move.', [
    ['Be3', 'Then f3, Qd2 and castle long', 'ag2 ta1 th1'],
    ['Be2', 'Then castle short and manoeuvre', 'po2 so1'],
    ['Bg5', 'Pin the knight and go straight into the main line', 'ta2 th2 ri1'],
    ['h3', 'A quiet move that leaves Black’s preparation behind', 'ra2 sy1 th-1'],
  ]),
  pos('qg-reply', 'b', 'd4 d5 c4', 'Your opponent opens 1.d4 d5 2.c4 and waits. You’re Black.', [
    ['...e6', 'Hold d5 with a pawn chain', 'so2 po1'],
    ['...c6', 'Hold d5 and keep the light bishop free', 'so1 po2'],
    ['...dxc4', 'Take the pawn now, hit the centre later', 'dy2 th1'],
    ['...e5', 'Give a pawn back at once', 'ga2 ri1 ra1'],
    ['...Nc6', 'Pieces before pawns', 'ra2 dy1'],
  ]),
  pos('vs-e4', 'b', 'e4', 'White has played 1.e4. What do you answer – not what you think is best, what you’d actually play tonight?', [
    ['...e5', 'so1 po1 th1'], ['...c5', 'dy2 ag1 th2'], ['...e6 or ...c6', 'so2 po1'], ['...d5', 'sy1 dy1 ra1'], ['...Nf6, ...d6 or ...g6', 'ra1 dy1 ri1'],
  ]),
  pos('vs-d4-c4', 'b', 'd4 Nf6 c4', 'After 1.d4 Nf6 2.c4, you pick the battlefield.', [
    ['...g6', 'Let White build a centre, then attack it', 'dy2 ag1'],
    ['...e6', 'Keep options open – ...Bb4, ...b6 or ...d5', 'po2 so1'],
    ['...c5', 'Unbalance at once – sometimes a pawn down', 'ga1 dy2'],
    ['...e5', 'A gambit almost nobody prepares for', 'ga2 ra2'],
    ['...d6', 'A quiet set-up you can play every game', 'sy2 so1'],
  ]),
  pos('first-move', 'w', '', 'The board is set and you have White. First move?', [
    ['1.e4', 'Open lines, early contact', 'ag1 ta1 th1'], ['1.d4', 'Central space, slower fight', 'po2 so1'],
    ['1.c4 or 1.Nf3', 'Flexible – decide the structure later', 'po1 dy1'], ['1.b3, 1.f4 or 1.g3', 'Off the main road', 'ra2 sy1'],
  ]),
  pos('ruy-3', 'b', 'e4 e5 Nf3 Nc6 Bb5', 'The Ruy Lopez. Black to play – what’s your third move?', [
    ['...a6', 'The main road, with decades of theory', 'th2 po1'], ['...Nf6', 'The Berlin – rock solid', 'so2'],
    ['...f5', 'The Schliemann – hit back at once', 'ga1 ri2 ag1'], ['...Bc5', 'Develop actively, keep it classical', 'dy1 ta1'],
    ['...d6', 'Hold e5 and keep it compact', 'so1 sy1 ra1'],
  ]),
  pos('e4e5nf3', 'b', 'e4 e5 Nf3', 'White attacks your e-pawn. What do you do?', [
    ['...Nc6', 'Defend and develop', 'so1 th1'], ['...Nf6', 'Counter-attack e4', 'so2 po1'],
    ['...d6', 'A pawn guards it – solid and compact', 'sy1 so1'], ['...f5', 'Counter-gambit, right now', 'ga2 ri2 ra1'],
    ['...d5', 'Give a pawn, open lines', 'ga2 ra2'],
  ]),
  pos('e4e5-2', 'w', 'e4 e5', 'You’re White after 1.e4 e5. Second move?', [
    ['Nf3', 'Develop and attack e5', 'po1 th1'], ['f4', 'The King’s Gambit', 'ga2 ag1 ri1'],
    ['Nc3', 'The Vienna – flexible, with f4 in reserve', 'dy1 ag1'], ['Bc4', 'Aim at f7 straight away', 'sy1 ra1'],
    ['d4', 'Open the centre now', 'ga1 ag1 dy1'],
  ]),
  pos('sicilian-2', 'w', 'e4 c5', 'Black plays the Sicilian. Your second move?', [
    ['Nf3', 'Open Sicilian next – lots of theory', 'th2 ta1'], ['Nc3', 'Closed, slow build-up', 'sy2 po1'],
    ['c3', 'Build a centre and avoid the main lines', 'so1 sy1 th-1'], ['d4', 'Then c3 – the Smith-Morra Gambit', 'ga2 ag1'],
    ['b4', 'The Wing Gambit', 'ra2 ri2'],
  ]),
  pos('french-3', 'w', 'e4 e6 d4 d5', 'The French. White to play – how do you meet the attack on e4?', [
    ['Nc3', 'Defend with a piece – sharp main lines', 'th2 ta1'], ['Nd2', 'Defend, avoid the pin', 'po2 so1'],
    ['e5', 'Grab space', 'ag1 sy1'], ['exd5', 'Clear the centre', 'so2 th-1'],
  ]),
  pos('caro-3', 'w', 'e4 c6 d4 d5', 'The Caro-Kann. Your third move?', [
    ['Nc3', 'Classical, lots of theory', 'th2 po1'], ['e5', 'The Advance – space and attack', 'ag2 dy1'],
    ['exd5', 'Exchange, then a quiet build-up', 'so2 po1'], ['f3', 'The Fantasy – rough and unusual', 'ri2 ra2'],
  ]),
  pos('kid-5', 'w', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', 'King’s Indian. White to play – how do you set up?', [
    ['Nf3', 'Classical development', 'po2 th1'], ['f3', 'The Sämisch – solid centre, then attack', 'ag2 so1'],
    ['f4', 'Four Pawns – grab everything', 'ri2 ag1'], ['Be2', 'Calm, keep options', 'so1 po1'],
    ['h3', 'A sly move that restricts Black', 'ra2 po1'],
  ]),
  pos('kid-black', 'b', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2', 'King’s Indian as Black. White has set up classically. Your move?', [
    ['...e5', 'The main line – kingside storm later', 'th2 ag1 dy1'], ['...c5', 'Hit the centre from the side', 'dy2'],
    ['...Na6', 'Flexible, a bit unusual', 'ra1 po1'], ['...Bg4', 'Trade a piece and ease the position', 'so2'],
  ]),
  pos('qgd-white', 'w', 'd4 d5 c4 e6 Nc3 Nf6', 'Queen’s Gambit Declined. Your fourth move?', [
    ['Bg5', 'The classical pin', 'th2 po1'], ['cxd5', 'The Exchange – a clear plan', 'po2 so1'],
    ['Nf3', 'Flexible development', 'so2'], ['Bf4', 'A modern, harmonious set-up', 'sy2'],
  ]),
  pos('d4d5-2', 'w', 'd4 d5', 'After 1.d4 d5, what’s your plan?', [
    ['c4', 'The Queen’s Gambit', 'th1 po1'], ['Bf4', 'The London – same set-up every game', 'sy2 so1'],
    ['Nf3', 'Keep options open', 'so1 po1'], ['e4', 'The Blackmar-Diemer Gambit', 'ga2 ri2'],
  ]),
  pos('scandi', 'b', 'e4 d5 exd5', 'Scandinavian. Black to play.', [
    ['...Qxd5', 'Take back with the queen', 'sy1 so1'], ['...Nf6', 'Take back later with the knight', 'dy1 po1'],
    ['...c6', 'Offer a pawn for development', 'ga2 ra1'],
  ]),
  pos('alekhine-4', 'w', 'e4 Nf6 e5 Nd5 d4 d6', 'Alekhine’s Defence. White’s fourth move?', [
    ['Nf3', 'The Modern – calm and strong', 'po2 so1'], ['c4', 'Chase the knight and build a big centre', 'ag2 th1'],
    ['exd6', 'Exchange and simplify', 'so2'], ['Bc4', 'An offbeat line with tricks', 'ra2 ta1'],
  ]),
  pos('italian-4', 'w', 'e4 e5 Nf3 Nc6 Bc4 Bc5', 'Italian Game. Fourth move?', [
    ['c3', 'Prepare d4', 'po1 th1'], ['d3', 'The slow Giuoco Pianissimo', 'so2 sy1'],
    ['b4', 'The Evans Gambit', 'ga2 ag1'], ['O-O', 'King safety first', 'so1 po1'],
  ]),
  pos('two-knights', 'w', 'e4 e5 Nf3 Nc6 Bc4 Nf6', 'Two Knights Defence. Your move?', [
    ['Ng5', 'Attack f7 – sharp and forcing', 'ag2 ta1 ri1'], ['d3', 'Quiet and solid', 'so2 sy1'],
    ['d4', 'Open the centre, gambit style', 'ga1 dy2'], ['Nc3', 'The Four Knights', 'so1 po1'],
  ]),
  pos('fried-liver', 'b', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5', 'You’re Black. White is going for f7. Your move?', [
    ['...Na5', 'The main line – a pawn down, active pieces', 'th2 dy1'], ['...Nxd5', 'Take back and dare White to sacrifice', 'ri2 ta1'],
    ['...Nd4', 'An offbeat, tricky reply', 'ra2 ta1'], ['...b5', 'A gambit inside a gambit', 'ga2 ri1 ra1'],
  ]),
  pos('slav-4', 'b', 'd4 d5 c4 c6 Nf3 Nf6 Nc3', 'Slav Defence. Black’s fourth move?', [
    ['...dxc4', 'Take the pawn, then ...Bf5', 'th2 po1'], ['...e6', 'The Semi-Slav – rich and sharp', 'dy2 th1'],
    ['...a6', 'The Chebanenko – flexible', 'po1 ra1'], ['...g6', 'An unusual fianchetto', 'ra2 so1'],
  ]),
  pos('nimzo-4', 'w', 'd4 Nf6 c4 e6 Nc3 Bb4', 'The Nimzo-Indian. White’s fourth move?', [
    ['Qc2', 'Avoid doubled pawns', 'po2 th1'], ['e3', 'Calm and classical', 'so2'],
    ['a3', 'Take the bishop pair, accept weaknesses', 'ri1 ag1'], ['f3', 'Prepare e4 at once', 'ag2 ra1'],
  ]),
  pos('vs-dutch', 'w', 'd4 f5', 'Black plays the Dutch. Your move?', [
    ['g3', 'Fianchetto – the main line', 'po2 th1'], ['Bg5', 'Something annoying', 'ra1 ta1'],
    ['e4', 'Gambit straight away', 'ga2 ag1'], ['c4', 'Classical space', 'po1 so1'],
  ]),
  pos('dragon-6', 'w', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', 'The Dragon. White’s sixth move?', [
    ['Be3', 'The Yugoslav Attack – castle long and storm', 'ag2 th2'], ['Be2', 'Classical – castle short', 'so2'],
    ['g3', 'Fianchetto – positional', 'po2'], ['f4', 'The Levenfish – direct', 'ri1 ra1 ag1'],
  ]),
  pos('d4nf6c4e6nf3', 'b', 'd4 Nf6 c4 e6 Nf3', 'White avoids the Nimzo with 3.Nf3. Black’s move?', [
    ['...d5', 'Into the QGD', 'so2'], ['...b6', 'The Queen’s Indian', 'po2'],
    ['...Bb4+', 'The Bogo-Indian', 'sy1 so1'], ['...c5', 'Benoni-style imbalance', 'dy2 ri1'],
  ]),
  pos('vs-english', 'b', 'c4', 'White opens 1.c4. Your reply?', [
    ['...e5', 'A reversed Sicilian', 'dy1 ag1'], ['...c5', 'Symmetry', 'so1 po1'],
    ['...Nf6', 'Wait and see', 'po1 sy1'], ['...f5', 'A Dutch flavour', 'ri1 ra1'], ['...b6', 'Something offbeat', 'ra2'],
  ]),
  pos('vs-nf3', 'b', 'Nf3', 'White opens 1.Nf3. Your reply?', [
    ['...d5', 'Take the centre', 'so2'], ['...Nf6', 'Mirror and wait', 'sy1 po1'],
    ['...c5', 'Sicilian-style', 'dy2'], ['...f5', 'Dutch-style', 'ri1 ra1'], ['...g6', 'Fianchetto first', 'sy1 dy1'],
  ]),
  pos('grand-prix', 'b', 'e4 c5 Nc3 Nc6 f4', 'You’re Black. White goes for a kingside attack with f4. Your move?', [
    ['...g6', 'Fianchetto and hold firm', 'so2'], ['...e6', 'Prepare ...d5', 'po2'],
    ['...d5', 'Hit back in the centre right now', 'dy2 ri1'], ['...d6', 'Solid and flexible', 'so1 sy1'],
  ]),
  pos('vs-morra', 'b', 'e4 c5 d4 cxd4 c3', 'The Smith-Morra Gambit. Do you take?', [
    ['...dxc3', 'Take it – let them prove it', 'ri1 th1 ta1'], ['...Nf6', 'Decline – into an Alapin', 'so2'],
    ['...d5', 'Decline with a central counter', 'so1 dy1'], ['...d3', 'Give the pawn back but cramp White', 'ra2 po1'],
  ]),
  pos('vs-kg', 'b', 'e4 e5 f4', 'The King’s Gambit. Your move?', [
    ['...exf4', 'Accept – the main line', 'th1 dy1 ta1'], ['...d5', 'The Falkbeer – a counter-gambit', 'ga1 ag1'],
    ['...Bc5', 'Decline and pin White down', 'so1 po1'], ['...d6', 'Decline quietly', 'so2'],
  ]),
  pos('caro-advance', 'w', 'e4 c6 d4 d5 e5 Bf5', 'Caro-Kann Advance. White’s fourth move?', [
    ['Nf3', 'The Short system – calm', 'po2'], ['Nc3', 'Sharp – g4 and h4 ideas', 'ag2 th1'],
    ['h4', 'Kick the bishop at once', 'ag1 ri1'], ['c3', 'Solid support for d4', 'so2'],
  ]),
  pos('winawer', 'w', 'e4 e6 d4 d5 Nc3 Bb4', 'The Winawer. White’s fourth move?', [
    ['e5', 'The main line – space and a sharp fight', 'th2 ag1'], ['exd5', 'Simplify', 'so2'],
    ['a3', 'Force the issue – a gambit', 'ri2 ga1'], ['Bd2', 'Quiet, with a gambit idea', 'ra2'],
  ]),
  pos('benko', 'w', 'd4 Nf6 c4 c5 d5 b5', 'The Benko Gambit. Do you take?', [
    ['cxb5', 'Take the pawn', 'th1 so1'], ['Nf3', 'Decline and develop', 'po2'], ['a4', 'Attack the chain', 'ra1 dy1'],
  ]),
  pos('budapest', 'w', 'd4 Nf6 c4 e5', 'The Budapest Gambit. Your move?', [
    ['dxe5', 'Take it and try to keep it', 'th1 ta1'], ['d5', 'Push past', 'po1 ra1'], ['e3', 'Ignore it calmly', 'so2'],
  ]),
  pos('pirc-4', 'w', 'e4 d6 d4 Nf6 Nc3 g6', 'The Pirc. Your fourth move?', [
    ['f4', 'The Austrian Attack', 'ag2 ri1'], ['Be3', 'Qd2 and castle long', 'ag1 sy1'],
    ['Nf3', 'Classical', 'po2'], ['Bg5', 'Something unusual', 'ra1 ta1'],
  ]),
  pos('tromp', 'b', 'd4 Nf6 Bg5', 'The Trompowsky. Your reply?', [
    ['...Ne4', 'Hit the bishop', 'dy2'], ['...e6', 'Solid', 'so2'], ['...d5', 'Take the centre', 'so1 po1'], ['...c5', 'Counter-attack', 'dy1 ri1'],
  ]),
  pos('petroff-3', 'w', 'e4 e5 Nf3 Nf6', 'The Petroff. White’s third move?', [
    ['Nxe5', 'Main line', 'th2'], ['d4', 'Open the centre', 'dy1 po1'], ['Nc3', 'Four Knights', 'so1'], ['Bc4', 'A gambit', 'ga2 ri1'],
  ]),
];

/* ---------- Dilemmas: no board, every answer defensible ---------- */
export const DILEMMAS: QuizQuestion[] = [
  dil('engine', 'The engine shows two moves. A keeps a small edge (+0.3) in a quiet position. B is slightly worse (−0.2) but both kings get exposed and the game turns wild. Equal time, rated game.', [
    ['A, every time', 'An edge is an edge', 'so2 po1'], ['B', 'The engine isn’t the one sitting opposite me', 'dy2 ri2'], ['It depends who I’m playing', 'A against stronger, B against weaker', 'dy1 ta1'],
  ]),
  dil('time-trouble', 'You have 40 seconds. Your opponent has 4 minutes. Your position is slightly worse but complicated.', [
    ['Trade pieces and try to hold', 'so2'], ['Keep it messy', 'Their extra time is worth less in chaos', 'ri2 dy1'],
    ['Play a safe move every time, instantly', 'sy1 po1'], ['Sacrifice something and make them use their time', 'ga1 ta1 ag1'],
  ]),
  dil('mate-in-4', 'You’re winning. You spot a queen sacrifice that mates in four. A plain move also wins – in about 25 moves.', [
    ['Sacrifice. That’s why I play', 'ag2 ri1'], ['Check the mate twice, then sacrifice', 'ta2'], ['Plain move. A win is a win', 'so2 po1'],
  ]),
  dil('structure', 'Which of these positions would you most like to have as White?', [
    ['Kings castled on opposite sides', 'Both sides throwing pawns at the other king', 'ag2 ta1'],
    ['An isolated queen’s pawn', 'Active pieces now, a long-term weakness later', 'dy2 ta1'],
    ['Queens off, better pawn structure', 'Nothing is happening – for them', 'po2 so1'],
    ['A closed centre and a slow kingside build-up', 'sy1 po1 ag1'],
  ]),
  dil('draw-offer', 'Last round. You’re slightly better with 15 minutes each, and a draw wins you a prize. Your opponent offers one.', [
    ['Accept – the prize is the point', 'so2'], ['Decline – I didn’t come here to draw', 'ag1 ri2'], ['Play on, but only with risk-free moves', 'po2'],
  ]),
  dil('rook-ending', 'You’re a pawn up in a rook endgame that is probably a draw. It’s late and your opponent is playing fast.', [
    ['Grind for 80 moves if needed', 'po2 so1'], ['Offer a draw', 'so1'], ['Give the pawn back to create a passed pawn somewhere else', 'dy2 ri1'],
  ]),
  dil('opp-castling', 'You castled short, your opponent castled long. The position is equal.', [
    ['Throw pawns at their king now', 'ag2 ri1'], ['Make my own king safe first', 'so2'], ['Open the centre instead', 'dy2'],
  ]),
  dil('piece-up-exposed', 'You’re a piece up, but your king is exposed and the opponent has some checks.', [
    ['Give the piece back to kill the attack', 'so2 po1'], ['Keep it and defend accurately', 'ta2 ri1'], ['Counter-attack – the best defence', 'ag2 ri1'],
  ]),
  dil('tangled-pawn', 'You can win a pawn, but your pieces will be awkwardly placed for about five moves.', [
    ['Take it – a pawn is a pawn', 'ri1 ta1 so-1'], ['Decline – harmony matters more', 'po2 so1'], ['Only if I can calculate it all the way', 'ta2'],
  ]),
  dil('move-3-surprise', 'On move 3 your opponent plays a move you’ve never seen.', [
    ['Just develop sensibly', 'so2 sy1'], ['Try to punish it right away', 'ag2 ta1'], ['Take a long think before going on', 'po1 th1'],
  ]),
  dil('unknown-gambit', 'Your opponent offers a pawn in a gambit you’ve never seen.', [
    ['Take it – make them prove it', 'ri1 ta1'], ['Decline and develop', 'so2'], ['Take it and give it back at the right moment', 'dy2 po1'],
  ]),
  dil('queen-trade', 'You can trade queens into a slightly better endgame, or keep the queens with chances for both sides.', [
    ['Trade – I’ll squeeze the endgame', 'po2 so1'], ['Keep them on – more ways to win', 'ag1 dy1 ri1'], ['Depends on the clock', 'ta1 dy1'],
  ]),
  dil('repetition', 'You’re slightly worse but the position is complicated. You can repeat moves for a draw.', [
    ['Take the draw', 'so2'], ['Avoid it – complications are where I win', 'ri2 dy1'], ['Only take it if I’m short of time', 'po1'],
  ]),
  dil('opening-poison', 'Your opponent leaves a pawn hanging, but taking it opens a file toward your king.', [
    ['Take it – they have to show something', 'ri1 ta1'], ['Leave it and keep my king closed', 'so2'], ['Calculate it out first', 'ta2 po1'],
  ]),
  dil('forgot-prep', 'Halfway through a sharp line you prepared, you forget what comes next.', [
    ['Play solid moves and get out of the theory', 'so2'], ['Trust my memory and keep going', 'th2 ri1'],
    ['Sacrifice to keep the initiative', 'ag2 ga1'], ['Work it out at the board, whatever the clock says', 'ta2'],
  ]),
  dil('lost-blitz', 'Blitz. You’re completely lost, but your opponent is down to 10 seconds.', [
    ['Play on with every trick I have', 'ri1 ta1'], ['Resign – it’s lost', 'so1 po1'], ['Play fast, simple moves and hope for a flag', 'sy1'],
  ]),
  dil('bishop-for-exchange', 'You can win the exchange, but you must give up your strong bishop and weaken the squares around your king.', [
    ['Win the exchange – material is material', 'so1 ta1'], ['Keep the bishop – it’s worth more here', 'po2 dy1'], ['Only if their attack can’t get going', 'ta1 so1'],
  ]),
  dil('forever-structure', 'You must play one pawn structure for the rest of your life. Which?', [
    ['An isolated queen’s pawn', 'dy2'], ['The Carlsbad (QGD Exchange)', 'po2 sy1'], ['King’s Indian pawn chains', 'ag2'],
    ['The open Sicilian', 'ta1 th2'], ['A London-style triangle', 'sy2 so1'],
  ]),
  dil('combo-or-plan', 'Pick one: a three-move combination that wins a pawn, or a long plan that improves every one of your pieces.', [
    ['The combination', 'ta2'], ['The plan', 'po2'], ['The combination, but I’d feel guilty', 'ta1 po1'],
  ]),
  dil('nervous-opponent', 'Your opponent looks nervous.', [
    ['Go for something sharp, quickly', 'ag2 ri1'], ['Keep it calm and let them make mistakes', 'po2 so1'], ['Change nothing – play the board', 'sy2'],
  ]),
  dil('after-loss', 'You lost game one of a weekend event. Game two, you have White.', [
    ['My safest opening', 'so2 sy1'], ['My sharpest opening', 'ag2 ri1'], ['Something they won’t expect', 'ra2'],
  ]),
  dil('bad-reputation', 'Your favourite gambit gets called “refuted” in a popular video.', [
    ['I keep playing it – most people won’t know', 'ga2 sy1'], ['I check it with an engine and decide', 'th2'], ['I quietly switch to something else', 'so1 ra1'],
  ]),
  dil('theory-nerd', 'Your opponent is known to have memorised a lot of theory.', [
    ['Go off the beaten track early', 'ra2'], ['Go into the main line anyway', 'th2 ag1'], ['Play my system and ignore them', 'sy2'],
  ]),
  dil('unsound-win', 'After a win, the engine shows your winning sacrifice was unsound.', [
    ['Still proud – it worked at the board', 'ri2 ag1'], ['A bit uneasy – I’ll be more careful', 'so2'], ['Curious – I want to know what they missed', 'ta1 th1'],
  ]),
  dil('plus2-or-plus07', 'After the opening: +2 in a razor-sharp position, or +0.7 in a quiet one.', [
    ['+2. Bring on the complications', 'ta2 ri1'], ['+0.7. I’ll convert it calmly', 'po2 so1'], ['Depends on the clock', 'dy1'],
  ]),
  dil('know-one-thing', 'You could know one thing perfectly. Which?', [
    ['Every opening line to move 20', 'th2'], ['Every endgame', 'po2 so1'], ['Every tactical pattern', 'ta2'], ['Every master’s plan in my openings', 'po1 sy1'],
  ]),
  dil('equal-boring', 'Move 25, equal and dry. Your opponent is higher rated.', [
    ['Offer a draw', 'so2'], ['Keep making small, useful moves', 'po2'], ['Unbalance it – even at some risk', 'ri2 dy1'],
  ]),
  dil('sac-to-attack', 'You can sacrifice a knight on f7 for a strong attack. You can’t calculate it to the end.', [
    ['Do it – intuition says yes', 'ri2 ag1'], ['Don’t – if I can’t see it, I don’t play it', 'so2'], ['Find a quieter move that keeps the idea', 'po1 ta1'],
  ]),
  dil('lower-rated', 'Your opponent is 300 points lower rated.', [
    ['Play solidly and wait for mistakes', 'po2 so1'], ['Go for a quick knockout', 'ag2'], ['Try a sharp line I’ve wanted to test', 'ra1 ri1'],
  ]),
  dil('higher-rated', 'Your opponent is 300 points higher rated.', [
    ['Play solidly and aim for a draw', 'so2'], ['Go all in – nothing to lose', 'ri2 ag1'], ['A surprise opening', 'ra2'], ['Play my normal game', 'sy2'],
  ]),
  dil('two-bishops', 'You can win the bishop pair, but your opponent gets a lead in development.', [
    ['Take the bishops – long-term edge', 'po2'], ['Keep development equal', 'so1 dy1'], ['Depends whether the centre is closed', 'po1 ta1'],
  ]),
  dil('promo-race', 'Both sides are racing to promote a pawn. You’re one tempo ahead – probably.', [
    ['Race – I counted it', 'ta2'], ['Stop their pawn first, to be safe', 'so2'], ['Count again. And again.', 'po1 so1'],
  ]),
  dil('flag-or-win', 'You’re winning on the board but low on time. Your opponent has plenty.', [
    ['Simplify into something easy to play', 'so2 po1'], ['Keep the attack going fast', 'ag2'], ['Pre-move safe moves', 'sy1'],
  ]),
];

/* ---------- How you see yourself ---------- */
export const SELF: QuizQuestion[] = [
  say('feel', 'Be honest: how do you want your games to feel?', [
    ['Like a knife fight', 'Sharp from the first moves', 'ag2 ta1'], ['Like a slow squeeze', 'Pressure that builds until something gives', 'po2 so1'],
    ['Like home', 'Familiar structures, familiar plans', 'sy2'], ['Like a puzzle they’ve never seen', 'Get them thinking early', 'ra2 ri1'],
  ]),
  say('refutation', 'A friend sends you a “refutation” of your favourite opening.', [
    ['I study it that evening', 'th2'], ['I switch openings – there’s always another', 'ra2'], ['I keep playing it – hardly anyone will know', 'sy2 ri1'], ['I look for a fix with the engine', 'ta1 th1'],
  ]),
  say('loss', 'Which loss stays with you longest?', [
    ['One where I played it safe and got ground down', 'ag2 dy1'], ['One where I gambled and it backfired', 'so2'], ['A draw I should have converted', 'po2'], ['A trap I’d seen before', 'th2 sy1'],
  ]),
  say('compliment', 'Which compliment would you most like to hear after a game?', [
    ['“What an attack!”', 'ag2'], ['“You saw everything.”', 'ta2'], ['“That was pure technique.”', 'po2 so1'], ['“I had no idea what was going on.”', 'ra1 ri1 dy1'], ['“You knew that line cold.”', 'th2 sy1'],
  ]),
  say('friends', 'How would your chess friends describe your play?', [
    ['Dangerous', 'ag2 ri1'], ['Hard to beat', 'so2'], ['Unpredictable', 'ra2 dy1'], ['Sharp-eyed', 'ta2'], ['Patient', 'po2'],
  ]),
  say('study', 'How do you actually learn openings?', [
    ['Books, courses and lines', 'th2'], ['By playing and losing', 'sy1 ri1'], ['Engine and database', 'th1 ta1'], ['I learn plans, not moves', 'po2 th-1'], ['I don’t, really', 'sy1 th-2'],
  ]),
  say('piece', 'Which piece feels most like you?', [
    ['The knight – tricky', 'ta1 ra1'], ['The bishop – long-range', 'po1 dy1'], ['The rook – steady and strong', 'so2'], ['The queen – everywhere at once', 'ag2'], ['The pawn – it all starts there', 'po2 sy1'],
  ]),
  say('dinner', 'Dinner with one world champion. Who?', [
    ['Tal – the magician', 'ri2 ag1'], ['Capablanca – effortless', 'po2 so1'], ['Kasparov – energy and preparation', 'dy1 th2'], ['Petrosian – the great defender', 'so2'], ['Carlsen – squeezes water from stone', 'po1 sy1'],
  ]),
  say('postmortem', 'After a game, what do you look at first?', [
    ['Tactics I missed', 'ta2'], ['Where my plan went wrong', 'po2'], ['Where I left my preparation', 'th2'], ['Where I lost my nerve', 'ag2'],
  ]),
  say('pawn-down', 'How do you feel about being a pawn down?', [
    ['Fine, if my pieces are active', 'ga2 dy1'], ['Uncomfortable', 'so2'], ['Depends who’s attacking', 'ta1 po1'],
  ]),
  say('motto', 'Pick a motto.', [
    ['Fortune favours the bold', 'ag1 ri2'], ['Slow and steady', 'so2 po1'], ['Know the plan, play the plan', 'sy2'], ['Surprise is half the battle', 'ra2'], ['Calculate, then trust it', 'ta2'],
  ]),
  say('first-10', 'What happens in your first ten moves?', [
    ['I play from memory', 'th2'], ['I think about every move', 'po1 ta1'], ['The same set-up, every game', 'sy2'], ['Something different each time', 'ra2'],
  ]),
  say('hate', 'Which do you hate more?', [
    ['A boring draw', 'ag1 ri1 dy1'], ['A wild loss', 'so2'], ['Both equally', 'po1'],
  ]),
  say('long-think', 'Your opponent spends ten minutes on move 8. You feel…', [
    ['Pleased – I’ve got them out of their book', 'ra1 th1'], ['Worried – they’re finding something', 'so1'], ['Nothing – I play my moves', 'sy2'],
  ]),
  say('knowledge', 'Your opening knowledge is…', [
    ['Deep, in a few lines', 'th1 sy1'], ['Wide but shallow', 'ra1 dy1'], ['Set-ups, not lines', 'sy2 th-1'], ['Whatever I remember on the day', 'ri1 th-1'],
  ]),
  say('switch', 'How often do you change openings?', [
    ['Almost never', 'sy2 so1'], ['Every few months', 'dy1'], ['All the time', 'ra2'],
  ]),
  say('chess-is', 'Chess is most like…', [
    ['A battle', 'ag2'], ['A puzzle', 'ta2'], ['Architecture', 'po2'], ['Poker', 'ri2 ra1'], ['A conversation', 'dy1 po1'],
  ]),
  say('watching', 'Watching top players, what grabs you?', [
    ['Sacrifices', 'ag1 ri1'], ['Manoeuvres', 'po2'], ['Opening novelties', 'th2'], ['Endgame technique', 'so1 po1'],
  ]),
  say('attack-defend', 'Attacker or defender?', [
    ['Attacker, always', 'ag2'], ['Defender – I enjoy holding', 'so2'], ['Counter-attacker', 'dy2'],
  ]),
  say('nervous', 'What makes you nervous at the board?', [
    ['Being attacked', 'ag1'], ['A long endgame', 'ta1'], ['An opening I don’t know', 'th1 sy1'], ['The clock', 'po1'],
  ]),
  say('ideal-win', 'Your ideal win?', [
    ['Mate in 25 moves', 'ag2'], ['A 70-move endgame grind', 'po2 so1'], ['A trap in 12 moves', 'ra1 ga1'], ['A positional squeeze', 'po2'],
  ]),
  say('gambit-offered', 'When someone offers you a gambit…', [
    ['I take it', 'ri1 ta1'], ['I decline politely', 'so2'], ['Depends on what I know', 'th2'], ['I offer one back', 'ga2'],
  ]),
  say('same-everywhere', 'Do you play the same openings in blitz and in long games?', [
    ['Yes, exactly the same', 'sy2'], ['Sharper in blitz', 'ga1 ri1'], ['More solid in blitz', 'so1'], ['Different – I experiment in blitz', 'ra2'],
  ]),
  say('quiet', 'The position looks quiet. You…', [
    ['Look for a plan', 'po2'], ['Look for a tactic', 'ta2'], ['Make a useful waiting move', 'so1 sy1'], ['Create an imbalance', 'dy2'],
  ]),
  say('hurts-more', 'Which hurts more?', [
    ['Missing a mate', 'ag2'], ['Blundering a piece', 'so2'], ['Spoiling a won endgame', 'po2'],
  ]),
  say('rule', 'Which opening rule do you break most?', [
    ['Don’t move a piece twice', 'dy1 ra1'], ['Don’t bring the queen out early', 'ri1 ra1'], ['Castle early', 'ag2'], ['Don’t grab pawns', 'ta1 ri1'], ['None – I follow them', 'so2 sy1'],
  ]),
];

/* ---------- Background, asked every time ---------- */
export const INFO: QuizQuestion[] = [
  { id: 'tc', q: 'What do you mostly play?', kind: 'info', options: opts([['Bullet or blitz', 'sy1 ga1 ra1'], ['Rapid', 'dy1'], ['Longer games', 'th1 po1']]) },
  {
    id: 'rating',
    q: 'What is your rating (Lichess or Chess.com rapid/blitz)?',
    kind: 'info',
    options: opts([['Under 1000', 'sy2 th-2'], ['1000 – 1400', 'sy1 th-1'], ['1400 – 1800', 'th1'], ['1800 – 2200', 'th2'], ['Over 2200', 'th3'], ['Not sure / no rating yet', '']]),
  },
];
