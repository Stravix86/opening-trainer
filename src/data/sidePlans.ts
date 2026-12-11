/**
 * Fuller plans for the learner's side in the shorter variations, which were written with a single
 * plan sentence per side. Keyed "opening/chapter"; each list replaces that side's plans.
 * Every plan is written for the final position of the line (that's where "Main ideas" draws it).
 * Moves with "..." are Black's, the others White's.
 */
type SidePlans = { white?: string[]; black?: string[] };
const W = (...white: string[]): SidePlans => ({ white });
const B = (...black: string[]): SidePlans => ({ black });

export const SIDE_PLANS: Record<string, SidePlans> = {
  // ---------- White openings ----------
  'italian/it-blackburne': W(
    'Use the lead in development: Bg5 pins the f6-knight to the queen.',
    'Qb3 lines up with the c4-bishop against f7.',
    'e4–e5 opens lines while Black’s king is still on e8.',
  ),
  'italian/it-two-knights-d3': W(
    'Nbd2–f1–g3: the knight heads for the kingside, eyeing f5.',
    'Bb3 and a4: keep the bishop away from ...Na5 and gain queenside space.',
    'When everything is ready, d3–d4 for the centre.',
  ),
  'italian/it-paris': W(
    'f4 and Kh1, then Qf3: use your extra space on the kingside.',
    'Bb3 keeps the bishop on the a2–g8 diagonal, out of reach of ...Na5.',
    'Be3, Qd2 and Rad1 put pressure on the backward d6-pawn.',
  ),
  'italian/it-h6': W(
    'Nd5 hits the b4-bishop and the f6-knight at once.',
    'If Black grabs with ...Bxc3 and ...Nxe4, Re1 turns the open e-file on the king.',
    'Black spent a move on ...h6: develop with Be3 and bring the rooks to the centre.',
  ),
  'italian/v-fried-liver': W(
    'Pile up on the pinned d5-knight: Qe4 adds a third attacker.',
    'd4 opens the centre – the king on e6 must not get away.',
    'Castle and put a rook on e1: every open line points at the king.',
  ),
  'ruy-lopez/ruy-classical': W(
    'Hold the c3–d4–e4 centre; h3 stops ...Bg4 pinning the f3-knight.',
    'Bg5 pins the f6-knight to the queen.',
    'd4–d5 when it gains time on the c6-knight.',
  ),
  'ruy-lopez/ruy-steinitz': W(
    'Keep your bishops: Bf1 if the b5-bishop is hit, then b3 and Bb2.',
    'f4 and Qf3: a kingside build-up with the extra space.',
    'Be3, Qd3 and Rad1 put pressure on the backward d6-pawn.',
  ),
  'ruy-lopez/ruy-bird': W(
    'c3 hits the d4-pawn: after cxd4 you have a big centre.',
    'e4–e5 with Re1 behind it opens the e-file toward the king on e8.',
    'Qb3 lines up with the c4-bishop against f7.',
  ),
  'ruy-lopez/ruy-modern-steinitz': W(
    'Re1, Nbd2–f1 and h3: the classical build-up, holding d4 and e4 together.',
    'Bc2 keeps the bishop safe from ...b5 and aimed at the kingside.',
    'If Black takes on d4, cxd4 leaves you two strong centre pawns.',
  ),
  'queens-gambit/qg-symmetrical': W(
    'Nb3 and Bd2 gain time on the a5-queen.',
    'g3 and Bg2: the bishop on the long diagonal hits b7.',
    'Castle and bring a rook to c1 or d1 – every tempo adds to your lead.',
  ),
  'queens-gambit/qg-bf4': W(
    'Qc2 and Rd1: queen and rook against Black’s d-pawn and the c-file.',
    'a3 rules out ...Bb4 pins; after ...dxc4, Bxc4 keeps pace.',
    'If Black ends up with an isolated d5-pawn, block it on d4 and trade minor pieces.',
  ),
  'queens-gambit/qg-semi-tarrasch': W(
    'Bc4, O-O and Rad1: the centre is yours.',
    'd4–d5 opens the position while your pieces point at the centre.',
    'With pieces aimed at the kingside, an attack is often the fastest plan.',
  ),
  'queens-gambit/v-albin': W(
    'Hold the extra e5-pawn: Nb3 hits d4, and Bf4 and Qc2 guard e5.',
    'Black castled long – push pawns at that king: b4–b5 and a4.',
    'Qa4 adds the queen to the queenside attack.',
  ),
  'queens-gambit/v-semi-slav': W(
    'Open the centre with dxe6 or e5 while Black’s king is still on e8.',
    'Re1 and Bg5 bring more pieces into the attack.',
    'Keep e4 covered: the b7-bishop is Black’s best piece.',
  ),
  'london/london-bd6': W(
    'Ne5 and f4: a grip on e5 with your pieces aimed at the king.',
    'Bxd6 and e3–e4: trade the bishop and open the centre.',
    'If Black plays ...c4, Bc2 and e4 hit back at once.',
  ),
  'london/london-qb6-nc3': W(
    'a4 keeps the knight on b5 – it can’t be chased by ...a6 without losing a pawn.',
    'Bf4 backs up Nd6+: look for forks on c7 and d6.',
    'Nf3, c3 and Bd3 to finish development.',
  ),
  'vienna/vienna-bc5': W(
    'Pin with Bg5, then Qd2 and O-O-O.',
    'Nd5 adds pressure on the pinned f6-knight.',
    'Use the extra space: f4 and e5 open lines toward Black’s king.',
  ),
  'vienna/vienna-gambit-exf4': W(
    'Win back material: Qxe5+ or dxe5, then Bxf4.',
    'Your lead in development is big – O-O-O and the open d-file point at Black’s king.',
  ),
  'vienna/v-vienna-bc4': W(
    'You have the two bishops: c3 and d4 open the position for them.',
    'Bb3 or a3 keeps the light bishop away from ...Na5.',
    'Bg5 pins the f6-knight to the queen.',
  ),
  'vienna/v-frankenstein': W(
    'A rook up for now: the a8-knight will be lost, so aim to keep an exchange and a pawn.',
    'Develop fast with d3, Nf3 and Bd2 – Black’s pawns and bishops are coming.',
    'Keep the queen close to the king: it’s your best defender.',
  ),
  'kings-gambit/kg-modern': W(
    'd4, Bxd5 and Nc3 gain time on the queen before Bxf4 wins the pawn back.',
    'Your rook on f1 already eyes f7 – the open f-file is your extra trump.',
  ),
  'kings-gambit/kg-falkbeer': W(
    'Qe2 pins the e4-knight: Nbd2 or Nc3 adds another attacker.',
    'Be3 trades off the strong c5-bishop.',
    'You’re a pawn up: if queens come off, the extra d5-pawn counts.',
  ),
  'kings-gambit/kg-schallopp': W(
    'Win back the f4-pawn – the h5-knight is its only real defender, and it has few squares.',
    'Nc3 and Bd2: quick development while the e5-pawn cramps Black.',
  ),
  'kings-gambit/kg-bishops': W(
    'Bxf4 wins the gambit pawn back with easy development.',
    'Black’s d5-pawn is isolated: Nf3, O-O and Bg5 put pressure on it.',
    'Castle and use the half-open f-file.',
  ),
  'kings-gambit/v-fischer-kg': W(
    'g3 hits the f4-pawn – the e2-knight and the c1-bishop back it up.',
    'Your big e4–d4 centre and quicker development are the trumps.',
  ),
  'kings-gambit/v-kgd-classical': W(
    'Big centre: Bd3 and O-O, then e5 or d5 for more space.',
    'Keep e4 protected – Black will hit it with ...Nf6, ...Re8 and ...d5.',
    'The f4-pawn backs up e5: a kingside push is the natural plan.',
  ),
  'scotch/scotch-qh4': W(
    'Re1 and Bf3 chase the queen and open the e-file toward d8.',
    'Ba3 takes d6 and e7 away from the king.',
    'Your knight on b5 aims at c7.',
  ),
  'scotch/scotch-nxd4': W(
    'f4 and Kh1, then e5 or f5: use the extra space on the kingside.',
    'Your central queen and the d3-bishop point at Black’s king.',
    'Black wants ...Re8 and ...Bf8 against e4 – keep it protected.',
  ),
  'scotch/scotch-bb4': W(
    'Nd2–b3 hits the c5-bishop; Be3 can trade it off.',
    'f4 and e5 open lines toward Black’s king.',
    'Black’s doubled c-pawns are a long-term target.',
  ),
  'scotch/v-scotch-gambit': W(
    'Challenge the e4-knight: f3 chases it, and Nd2 trades it off.',
    'Be3 and c3 keep d4 solid; the e5-pawn cramps Black.',
    'f4–f5 with the rook behind it opens lines toward Black’s king.',
  ),
  'danish/danish-nxc3': W(
    'Qb3 and Bc4 aim at f7: Ng5 brings a third attacker.',
    'Castle and put the rooks on d1 and e1, then e5 opens lines.',
    'Black has an extra pawn but is behind in development – keep the initiative.',
  ),
  'danish/danish-nf6': W(
    'Hit the d5-knight with Bc4, Nc3 and Qb3.',
    'Keep the d4–e5 centre: castle and put a rook on e1 to support it.',
  ),
  'danish/danish-schlechter': W(
    'Your bishops on c4 and b2 rake f7 and g7 – trades in the centre open them up.',
    'Qd4 or Qb3 adds the queen to the attack.',
    'Rooks to e1 and d1: Black’s king is still in the centre.',
  ),
  'danish/v-danish-declined': W(
    'O-O and Be3, keeping d4 protected.',
    'The queen on d5 is exposed: develop with tempo, and look for d4–d5 when it opens lines.',
    'Keep pieces on – the isolated pawn gives you space and activity, not a good endgame.',
  ),
  'catalan/catalan-open': W(
    'Bf4 and Rfd1: pressure on c7 and the d-file.',
    'Nbd2 or Nc3 and e4 blunt the b7-bishop.',
    'Your g2-bishop is the Catalan’s main piece – keep it.',
  ),
  'catalan/catalan-bb4': W(
    'Qc2 and Rd1: pressure on d5 and the d-file.',
    'Your g2-bishop presses on d5 and b7 – keep the c4 tension.',
    'Nc3 and e4 if Black stays passive.',
  ),
  'catalan/catalan-c5': W(
    'Nd2–c4 hits the d6-pawn.',
    'a4 stops ...b5 and keeps c4 for the knight.',
    'Castle, play e4 and put a rook on e1: the e4–e5 push is your main break.',
  ),
  'catalan/catalan-qa4': W(
    'Nc3 and e4 gain time on the d5-bishop.',
    'Castle and keep the long diagonal: your g2-bishop is the Catalan’s main piece.',
  ),
  'catalan/v-closed-catalan': W(
    'b3 and Bb2 finish development.',
    'Rd1 supports the d4–e4 centre and watches ...dxe4.',
    'e4–e5 when it gains space and kicks the f6-knight.',
  ),
  'english/english-botvinnik': W(
    'Rb1 and b4–b5: queenside expansion.',
    'Nd5 is a great outpost, covered by the c4- and e4-pawns.',
    'f4 and Be3 for a push in the centre and on the kingside.',
  ),
  'english/english-agincourt': W(
    'Two bishops on b2 and g2 aim at d5 and the kingside.',
    'Nc3, Qe2 and Rd1, then cxd5 or d4 at the right moment.',
    'If Black plays ...d4, exd4 opens the e-file.',
  ),
  'english/english-c6': W(
    'Qc2 and Bd3: stop ...e5 and aim at h7.',
    'Castle – your b2-bishop watches the long diagonal.',
    'Rd1, then cxd5 or d4 at the right time.',
  ),
  'english/english-mikenas': W(
    'Nf3 and Bd3: develop and support your c3–c4–d4 centre.',
    'Bg5 gains time on the f6-queen.',
    'Black wants ...c5 and ...e5 – keep d4 strong.',
  ),
  'english/english-reversed-dragon': W(
    'a3 and b4–b5: chase the c6-knight and gain queenside space.',
    'Be3 and Rc1: your rook on the half-open c-file hits c7.',
    'Your g2-bishop rakes the long diagonal toward b7.',
  ),
  'english/v-english-symmetrical': W(
    'a3, Rb1 and b4: break the symmetry on the queenside.',
    'Qd2 and Bh6 trade off Black’s g7-bishop.',
    'Or prepare d4 with e3 – a central break.',
  ),
  'smith-morra/morra-d3': W(
    'The c4–e4 bind controls d5: Nc3, h3 and Be3 complete it.',
    'Keep Black cramped – ...b5 and ...d5 must never work.',
    'Use the space slowly: Qe2, Rfd1 and pressure on d6.',
  ),
  'smith-morra/morra-d5': W(
    'Isolated d-pawn: O-O, Be3 and Rc1, then d4–d5 when it opens lines.',
    'Qb3 hits b7.',
    'Black’s queen on a5 is exposed: develop with tempo.',
  ),
  'smith-morra/morra-classical': W(
    'Use d5: Nd5 and Bg5 fight for the hole ...e5 left.',
    'h3 and Be3, then Rac1 – rooks on the open c- and d-files.',
    'The d6-pawn is backward: keep it under pressure.',
  ),
  'bird/bird-nf6': W(
    'Qe1–h4 and f5: the classic Bird kingside attack.',
    'Nc3 and e4 for more central space.',
  ),
  'bird/bird-c5': W(
    'Bxc6 doubles Black’s pawns and gives you the e5-square.',
    'd3, Qe1 and e4: your centre, with Qh4 or f5 ideas.',
  ),
  'bird/bird-d5-c5': W(
    'Qe1, Nbd2 and e4: the central break.',
    'Ne5 and Qh4 or Qg3: aim at Black’s kingside.',
    'Bxc6 if it helps the knight settle on e5.',
  ),
  'bird/v-froms': W(
    'You’re a pawn up: hold e5 with Bf4 and Nc3.',
    'With queens off, your king is safe on d1 – e3 and Ke1 or Kc1 finish development.',
    'Trade pieces: every trade brings the extra-pawn ending closer.',
  ),
  'polish/polish-d5': W(
    'b5 takes c6 from Black’s knight: back it up with a4 and c4.',
    'Be2, O-O and Ne5: the b2-bishop supports a knight on e5.',
  ),
  'polish/polish-nf6': W(
    'Bishops on b2 and g2 aim at the centre and the g7-bishop.',
    'c4 and Nf3: control d5 before Black plays ...d5.',
    'a3 keeps the b4-pawn protected.',
  ),
  'polish/polish-e5-d6': W(
    'Your b2-bishop and f3-knight hit e5; d2–d4 adds a third attacker.',
    'b5, a4 and Nc3: grab space on the queenside.',
  ),
  'polish/polish-e6': W(
    'b5 cramps Black: the knight can’t use c6, and a4 holds the pawn.',
    'c4 hits d5, while the b2-bishop eyes f6 and g7.',
    'Ne5 is a strong post backed by the b2-bishop.',
  ),
  'four-knights/fk-rubinstein': W(
    'Hold the extra pawn: d3 and Be3 keep things solid.',
    'h3 questions the g4-bishop; castle once it’s safe.',
    'Black’s d4-knight is strong – trade it when you can.',
  ),
  'four-knights/fk-scotch': W(
    'Pin with Bg5, then Qf3 hits f6 and d5.',
    'Ne2–d4 aims at the c6-square and Black’s loose pawns.',
    'Your pawn structure is better – trades favour you.',
  ),
  'four-knights/fk-italian': W(
    'O-O and d4: a small but lasting space edge.',
    'Your e4-bishop eyes c6 and h7.',
    'Castle, put a rook on e1 and play d4 – keep it simple; the position is balanced.',
  ),
  'four-knights/v-scotch-four-knights': W(
    'Qf3 adds pressure to the pinned f6-knight.',
    'Ne2–d4 aims at the c6-pawn.',
    'Na4 eyes c5 and the dark squares.',
  ),
  'ponziani/ponz-nf6': W(
    'Qd4 and Bd3 pile up on the e4-knight.',
    'Your d5-pawn cramps Black – keep it.',
    'Castle quickly and keep Black’s knights on the run.',
  ),
  'ponziani/ponz-d5': W(
    'c4 chases the d5-queen.',
    'Castle and put a rook on e1: the e-file points at Black’s king.',
    'dxe5 opens lines while the c6-knight is pinned.',
  ),
  'bishops-opening/bo-urusov': W(
    'O-O-O: your rook lands on d1 straight away.',
    'Rhe1 and Nd5: pressure on e7 and f6.',
  ),
  'bishops-opening/bo-bc5': W(
    'Qh5 hits f7 and the c5-bishop at once.',
    'fxg7 rips open Black’s kingside.',
  ),
  'trompowsky/tromp-d5': W(
    'Nge2 and O-O: keep things steady.',
    'e3–e4 to take the centre.',
    'The doubled f-pawns hurt Black in the endgame – trade pieces.',
  ),
  'trompowsky/tromp-c5': W(
    'c3 blunts the g7-bishop.',
    'Nd2–c4 hits the b6-queen.',
    'Your d5-pawn gives space; c4 or e4 later.',
  ),
  'colle/colle-bf5': W(
    'c4 opens the centre against the d5-pawn.',
    'Ba3 trades off Black’s good bishop.',
    'Qd3 eyes f5 – Black’s doubled f-pawns are targets.',
  ),
  'colle/colle-g6': W(
    'b4–b5: grab queenside space.',
    'Qb3 or Qc2 adds pressure to d5.',
    'b3 and Bb2 finish development.',
  ),
  'torre/torre-h6': W(
    'O-O-O, then g4–g5 to hit the queen and open lines.',
    'e4–e5 gains time on the f6-queen.',
  ),
  'torre/torre-c5-qb6': W(
    'O-O and Rb1 chase the queen with gain of time.',
    'Nc4 hits the b2-queen.',
    'e4 opens lines while Black’s queen is far away.',
  ),
  'kia/kia-dxe4': W(
    'e5 chases the f6-knight and grabs space.',
    'Nb3 hits the c5-bishop.',
    'Nc4 and Rd1 – the d-file is open.',
  ),
  'kia/kia-c5': W(
    'e5 kicks the f6-knight – the start of the King’s Indian Attack.',
    'Nf1, h4 and Nh2–g4 bring the knight to the kingside.',
    'Bf4 backs up the e5-pawn.',
  ),
  'reti/reti-e6': W(
    'Bb2: two bishops aimed at the centre.',
    'Qc2 and Rfd1, then d4 or cxd5 when it helps.',
  ),
  'reti/reti-dxc4': W(
    'Nc3, Qe2 and Rfd1: active pieces around the d4-pawn.',
    'e3–e4 or d4–d5: central breaks.',
  ),
  'reti/v-reti-d4': W(
    'Nb5 gains time on the d4-queen and eyes c7.',
    'd3 and Be3: develop with tempo.',
    'Castle and keep the lead in development.',
  ),
  'larsen/larsen-d5': W(
    'Ne5: a strong outpost backed by the b2-bishop.',
    'c4 and Nc3 put pressure on d5.',
    'Or d3, Nbd2 and Qe2 for a slower build-up with e4.',
  ),
  'larsen/larsen-nf6': W(
    'Big centre: Nf3, Bd3 and O-O.',
    'e4–e5 chases the f6-knight if Black allows.',
  ),
  'closed-sicilian/cs-e6': W(
    'Nf4 and Bg5: put pressure on d5.',
    'Castle and put a rook on e1: take the open e-file.',
    'If ...d4, Ne4 hits the c5-square.',
  ),
  'closed-sicilian/cs-grand-prix': W(
    'Open the f-file with fxe6 or fxg6.',
    'O-O, Qe1–h4 and d3: the kingside attack.',
    'Your c4-bishop points at e6 and f7.',
  ),
  'rossolimo/ross-e6': W(
    'c3 and d4: open the centre while Black’s king is still on e8.',
    'c4 or Nc3 chases the d5-knight.',
    'Your e1-rook eyes e6 down the open e-file.',
  ),
  'rossolimo/ross-d6': W(
    'Nd5: the hole ...e5 left is yours.',
    'Nd2–c4 attacks the backward d6-pawn.',
    'Castle and bring a rook to d1 for more pressure on d6.',
  ),
  'panov/panov-g6': W(
    'Bf3 and Nge2 hold the extra d5-pawn.',
    'Your queen on b3 guards d5 and watches b7.',
  ),
  'panov/panov-nc6': W(
    'Qb3 hits d5 and b7 at once.',
    'Ne5 attacks the g4-bishop and the c6-knight.',
    'Bb5 pins the c6-knight.',
  ),

  // ---------- Black openings ----------
  'sicilian/sic-bowdler': B(
    '...d4 gains space and chases the c3-knight.',
    '...Ng6, ...Be7 and ...O-O: a comfortable French-like set-up.',
    'If White takes on d5, ...exd5 frees your c8-bishop.',
  ),
  'sicilian/sic-wing': B(
    'A pawn up: finish developing with ...Nc6, ...Nf6 and ...O-O.',
    'Your queen on d5 is strong – keep it central and watch the open a-file.',
    '...e4 gains space and chases the f3-knight.',
  ),
  'sicilian/sic-ross-g6': B(
    'The knight goes round: ...Nf6–d7–f8–e6, aiming at d4 and f4.',
    'Keep the bishop pair and the dark squares – ...h6 stops Bg5 ideas.',
    '...b6 supports the c5-pawn so the doubled pawns stay solid.',
  ),
  'sicilian/v-taimanov': B(
    'Queenside counterplay against White’s king: ...b5, ...Bb7 and ...Rc8.',
    '...Nc4 hits the d2-queen and the e3-bishop.',
    '...d5 strikes in the centre when White’s pieces are busy on the wing.',
  ),
  'sicilian/v-accelerated-dragon': B(
    '...b4 and ...a5–a4: push the queenside pawns at White’s king and the b3-bishop.',
    '...Rc8 and ...Qa5: use the open c-file.',
    'Your g7-bishop is the key piece in attack and defence – don’t trade it lightly.',
  ),
  'french/fr-rubinstein': B(
    '...O-O, ...b6 and ...Bb7: the c8-bishop joins on the long diagonal.',
    'Your pawns have no weaknesses – trades are welcome, and ...Qc7 or ...Rd8 finish the job.',
  ),
  'french/fr-steinitz': B(
    '...b4 chases the c3-knight; ...Bb7 and ...Qb6 add pressure on d4.',
    '...cxd4 and ...Bc5 trade off White’s strong e3-bishop.',
    'Your king can wait in the centre – the kingside belongs to White’s f4–f5.',
  ),
  'french/fr-advance-bd7': B(
    'Pile up on d4: ...Qb6 and ...cxd4 open the c-file.',
    'The g6-knight eyes e5: ...Be7 and ...O-O prepare ...f6 to break the chain.',
    '...Rc8 adds to the queenside pressure.',
  ),
  'caro-kann/ck-fantasy': B(
    'Hit the centre: ...cxd4 and ...Nc6 add pressure on d4 and e4.',
    '...O-O, ...b6 and ...Bb7 bring another piece against e4.',
  ),
  'caro-kann/ck-karpov': B(
    '...Bd6, ...O-O and ...Nd5: a solid, hard-to-crack position.',
    '...Bxf3 when it helps, and ...c5 later to free the game.',
    '...Qc7 and ...Rd8 put pressure on the d4-pawn.',
  ),
  'caro-kann/ck-short': B(
    'Pile up on d4: ...Nc6, ...Qb6 and ...cxd4.',
    'Your f5-bishop is outside the pawn chain – keep it, with ...h6 and ...Bg6 if White plays Nh4.',
  ),
  'scandinavian/scan-qd8': B(
    '...e6, ...Nbd7 and ...Bd6: a solid structure with no weaknesses.',
    '...Qb6 or ...Qa5 pressure b2 and d4.',
    'White has the two bishops – keep the position closed and trade when you can.',
  ),
  'scandinavian/scan-portuguese': B(
    'Develop with tempo: ...Bb4+, ...Qe7 and ...O-O-O.',
    'Take back the e6-pawn with ...Bxe6 or ...fxe6 when it suits you – no hurry.',
    'Use the d-file against d4 once your king has castled.',
  ),
  'scandinavian/scan-nf3': B(
    '...Bxf3 removes a defender of d4 – then queen, rook and knight all hit it.',
    '...e5 opens the centre while White’s king is still on e1.',
    '...Nf6 and ...e6 finish development.',
  ),
  'scandinavian/v-nf6': B(
    'Pile up on d4: ...Nc6, ...Bg4 and the g7-bishop.',
    'Castle, then strike with ...c5 or ...e5 – a pawn break makes White’s centre a target.',
  ),
  'kings-indian/kid-averbakh': B(
    '...Re8: the open e-file is yours.',
    '...Bf5 and ...Nbd7–e5: active pieces in the space White left.',
    'Queenside play with ...a6 and ...b5.',
  ),
  'kings-indian/kid-petrosian': B(
    '...Nc5: the knight hits e4, and ...a5 means b4 can’t chase it.',
    'Unpin with ...Qe8 (or ...g5 and ...Nh5), then prepare ...f5.',
  ),
  'kings-indian/kid-makogonov': B(
    '...Nc5 hits e4; ...a5 keeps the knight there.',
    '...c6 and ...cxd5: play on the queenside, away from White’s kingside pawns.',
  ),
  'kings-indian/v-four-pawns': B(
    '...Bxf3 removes a defender of e5; ...Nbd7 and ...Re8 hit the e4-pawn.',
    'Keep ...Re8 and ...Nbd7 ready to meet e4–e5.',
    '...b5 and ...c4 on the queenside if the centre stays closed.',
  ),
  'petroff/petroff-three-knights': B(
    '...d5 and ...Nc6: support the e4-knight and finish development.',
    'Your rook on e8 controls the open e-file.',
    'White has the two bishops – keep the centre stable and develop calmly.',
  ),
  'petroff/petroff-copycat': B(
    'In your own games, always play 3...d6 first – then take on e4.',
    'If you end up here a pawn down: ...Be6, ...O-O-O and pressure on e5 give some play.',
  ),
  'petroff/petroff-bc4': B(
    '...d6 and ...Be6 blunt the c4-bishop and keep e5.',
    '...Nc6 and ...O-O-O: get your king off the e-file.',
    'You’re a pawn up – worth keeping once your king is safe.',
  ),
  'petroff/v-petroff-steinitz': B(
    'The e4-knight is your best piece: support it with ...O-O and ...f5 if needed.',
    '...Qh4: the queen and the d6-bishop aim at h2.',
    'Against c4, keep d5 with ...c6.',
  ),
  'pirc/pirc-150': B(
    '...Bxh6 Qxh6, then ...Nbd7 and ...Bb7 – your king can stay in the centre for a while.',
    '...b4 chases the c3-knight; ...Qa5 and ...a5 join the queenside attack.',
    '...e5 or ...c5 strike at White’s centre.',
  ),
  'pirc/pirc-bg5': B(
    '...b5 and ...Nbd7: queenside space, then ...Qa5 or ...b4.',
    '...g5 and ...Nh5 can trade the h4-bishop.',
    'Don’t castle straight into White’s kingside attack – watch h4–h5.',
  ),
  'alekhine/alek-nc3': B(
    '...cxd4 and ...Qb6: hit d4 and b2.',
    '...Be7, ...O-O and ...f6 to break e5.',
    '...a6 and ...b5 for queenside space.',
  ),
  'alekhine/alek-chase': B(
    '...b6 breaks the c5-pawn and opens lines for your pieces.',
    '...Nc6 and ...d6 hit e5 – White’s pawns are far advanced and need support.',
    'Watch for Qg4 hitting g7 – ...g6 or ...O-O covers it.',
  ),
  'alekhine/v-alekhine-exchange': B(
    'Hit d4: ...Nc6 and ...Bg4 join the g7-bishop.',
    '...e5 trades off White’s d-pawn and frees your game.',
  ),
  'philidor/phil-bc4': B(
    '...Re8 and ...Bf8: pressure on the e4-pawn.',
    '...c6 and ...d5 free your game.',
    'Look for ...Nxe4 tricks if e4 is underdefended.',
  ),
  'philidor/phil-bg4': B(
    'In your own games, play 3...exd4 or 3...Nf6 instead of 3...Bg4.',
    'If you get here, ...Qe7 saves f7 – b7 falls, but ...Qb4+ forces the queens off.',
  ),
  'philidor/v-philidor-exchange': B(
    'Pressure on e4 from the e8-rook and the f6-knight; ...Nbd7–c5 adds a third attacker.',
    '...c6 and ...Qb6 hit d4 and b2.',
    '...c5 and ...Nc6 chase the d4-knight.',
  ),
  'stafford/staf-nf3': B(
    '...Bg4 and ...f5 support the e4-knight.',
    '...Nb4 can trade off White’s d3-bishop.',
    'You’re a pawn down: active pieces are your compensation.',
  ),
  'stafford/staf-bg5-trap': B(
    'Look for ...Nxe4 and ...Bxf2+ tricks.',
    'The c5-bishop and ...Nxe4 together make f2 White’s weak point.',
  ),
  'latvian/lat-exf5': B(
    '...Bxf5 wins the pawn back.',
    '...Nc6, ...Bd6 and ...Rhe8: active pieces, and the e4-pawn gives space.',
    'Without queens, your king on f7 is safe – use it.',
  ),
  'latvian/lat-d4': B(
    '...d5 kicks the c4-knight and supports e4.',
    '...Nc6 and ...Bf5: develop and hold e4.',
    'Your rook on f8 uses the half-open f-file.',
  ),
  'benoni/ben-modern-h3': B(
    '...b4 and ...c4: the queenside majority rolls.',
    '...Re8 and ...Nbd7 to stop e5.',
    'If Bxb5, ...Nxe4 Nxe4 Qa5+ wins the piece back.',
  ),
  'benoni/ben-nd2': B(
    '...Nc7, ...Rb8 and ...b5: get the queenside pawns moving.',
    'Your rook on e8 and the g7-bishop keep e4–e5 under control.',
  ),
  'benoni/v-benoni-taimanov': B(
    '...Qh4+ first: after g3, ...Qe7 pins the e4-pawn and stops e5 for now.',
    'a4 has given you b4 for good: ...O-O, ...Na6 and ...Nb4.',
    'After castling, a rook on e8 and ...Nf6 hold back e5.',
  ),
  'benoni/v-benoni-fianchetto': B(
    '...b5 – the b8-rook supports the push, and ...bxa4 opens lines.',
    '...Ne5: the knight eyes c4 and d3 before White’s knight gets there.',
    'Your e8-rook and f6-knight fight for e4 against White’s e2–e4.',
  ),
  'benko/benko-b6': B(
    '...Bg7, ...O-O and ...Nbd7: finish development first.',
    'The b-file and the long diagonal both point at b2: ...Rb8 and the g7-bishop.',
  ),
  'benko/benko-e3': B(
    '...e6 hits d5 – open the centre while White’s rook is on a3.',
    'Open the a- and b-files with ...axb5, then ...Qb6 and ...Rb8.',
  ),
  'benko/v-benko-declined': B(
    '...O-O and ...Nbd7, then the b-file with ...Rb8.',
    'Your queen on b6 and the g7-bishop both hit b2.',
    '...e6 later to strike at d5.',
  ),
  'englund/englund': B(
    'Fast development and pressure on e5 with ...Qe7 and ...Nc6.',
    'The trap needs Bf4 – against other moves, just develop and win back e5 if you can.',
  ),
  'englund/englund-main': B(
    'Develop fast for the pawn: ...Be6 and ...O-O-O.',
    'Your queen and rooks on the e-file make White’s king uneasy – ...Ne4 adds pressure.',
  ),
  'englund/eng-hartlaub': B(
    '...h6, ...Nc6 and ...O-O, then a rook to e8: use the lead in development.',
    '...Bf5 and ...Qe7: quick activity for the pawn.',
  ),
  'englund/eng-nf3': B(
    'A reversed Advance French: ...Bd6, ...O-O and ...Qe7 aim at the kingside.',
    'Keep e4 strong with ...Bf5, and a rook on e8 after castling.',
  ),
  'nimzo-indian/nimzo-nf3': B(
    '...dxc4 and ...Nc6: aim at the isolated d4-pawn.',
    '...Nc6 and ...Be7: a solid isolated-pawn middlegame.',
  ),
  'nimzo-indian/nimzo-f3': B(
    '...f5 stops e4 and keeps the light squares yours.',
    '...Qa5 and ...Nd7 win back the c5-pawn; c3 is weak too.',
  ),
  'nimzo-indian/v-nimzo-samisch': B(
    '...Na5, ...Ba6 and ...Rc8: pile up on the weak c4-pawn.',
    '...f5 meets White’s kingside plans – the e8-knight makes room for it.',
  ),
  'grunfeld/grun-bf4': B(
    '...Nc6 and ...Be6: develop with tempo against the c4-bishop.',
    'Equal material and active pieces: ...Rd8 on the open d-file.',
  ),
  'grunfeld/grun-bg5': B(
    'Hold the extra c4-pawn: ...Nd7–b6 and ...Bd5 support it.',
    '...Bg7 and ...c5 hit White’s centre and the c3-pawn.',
  ),
  'grunfeld/v-grunfeld-russian': B(
    '...Nb6 gains time on the c4-queen.',
    '...Nc6 and ...Bxf3 pile up on d4.',
    '...e5 or ...c5 to break White’s centre when your pieces are ready.',
  ),
  'dutch/dutch-bg5': B(
    '...Bg7, ...Nc6 and ...e5: take the centre while White’s bishop is shut out on g3.',
    'Watch your king: with pawns on f5, g4 and h6, castling short is risky.',
  ),
  'dutch/dutch-nc3': B(
    '...Bd6 challenges the f4-bishop.',
    'Stonewall: ...O-O, ...c6 and ...Ne4 on the strong e4-square.',
  ),
  'dutch/dutch-classical': B(
    '...Qh5: the queen joins the kingside attack.',
    '...e5 – the main break, backed by the d6-pawn and the queen.',
    '...Nc6 or ...a5 and ...Na6 to support ...e5.',
  ),
  'dutch/v-staunton': B(
    'Keep the extra pawn: ...e5 or ...e6 frees the f8-bishop.',
    '...Nxg5 removes White’s best attacking piece if it gets the chance.',
  ),
  'budapest/budapest': B(
    '...a5 stops b4 and lets the rook out with ...Ra6–h6.',
    'Your e5-knight is strong – keep it there.',
    '...b6 and ...Bb7 add a bishop on the long diagonal.',
  ),
  'budapest/buda-nf3': B(
    '...a5, then ...Ra6–h6 – the Budapest rook lift.',
    '...d6 and ...Bf5: develop and keep the e5-knight strong.',
  ),
  'budapest/buda-e4': B(
    'Pressure on e4 with the e7-queen; ...Bxc3+ adds to it.',
    '...d6 and ...Na6–c5: the knight hits e4.',
    '...O-O, then a rook to e8 when the e-file opens.',
  ),
  'budapest/v-fajarowicz': B(
    '...Bd6, ...O-O and ...Qe7 – your pieces are already active.',
    '...e4 chases the f3-knight and gains space.',
  ),
  'queens-indian/qid-nc3': B(
    'Keep the e4-knight strong – ...f5 can support it.',
    '...Bxc3+ gives White doubled c-pawns.',
    'Light squares: ...d6, ...Nd7 and the b7-bishop.',
  ),
  'queens-indian/v-qid-petrosian': B(
    'Hit the centre: ...cxd4, ...Nc6 and ...Rc8.',
    'Your b7-bishop and ...Nd7–f6 put pressure on e4.',
    'Watch your king: White’s bishops point at the kingside.',
  ),
  'bogo-indian/bogo': B(
    '...e5 and ...f5: kingside play.',
    'Keep the position closed – White’s bishop pair wants open lines.',
  ),
  'bogo-indian/bogo-nbd2': B(
    '...c5 and ...Nc6 undermine d4.',
    '...Qb6 adds pressure on d4 and b2.',
    '...f6 hits e5 from the other side.',
  ),
  'bogo-indian/bogo-a5': B(
    '...dxc4 grabs the pawn and gives your c6-knight b4.',
    '...Nb4 hits the c2-queen.',
    '...O-O, and ...Bxd2+ when it helps.',
  ),
  'slav-defence/slav-slow': B(
    'Your rook on h8 eyes h2 down the half-open h-file – no hurry to castle short.',
    '...Nbd7, ...Bd6 and ...Qc7: a rock-solid set-up.',
    '...e5, or ...dxc4 and ...c5, frees your game.',
  ),
  'qgd/qgd-cambridge': B(
    '...Bb4 and ...Ne4: pile up on the pinned c3-knight.',
    '...dxc4 adds pressure and frees d5 for your knight.',
    '...Ne4 also hits the g5-bishop.',
  ),
  'qgd/qgd-elephant': B(
    'You’re a piece up: develop and trade.',
    'Remember the pattern: ...Nxd5 Bxd8 Bb4+ wins the queen back with interest.',
  ),
  'qgd/v-qgd-exchange-black': B(
    '...Nf8–g6 and ...Bd6: bring the pieces to the kingside.',
    '...Ne4 when it’s well supported – it trades off White’s good pieces.',
    '...a5 or ...a6 slows White’s b4–b5 minority attack.',
  ),
  'qga-defence/qga-e3-e5': B(
    'Blockade with a knight on d5: ...Nbd7–b6–d5.',
    '...Bg4 adds pressure on d4 by pinning the f3-knight.',
    'Trade minor pieces – endgames favour you against the isolated pawn.',
  ),
  'qga-defence/v-qga-e4-b': B(
    'Hold the extra d4-pawn as long as you can.',
    '...Nf6, ...O-O and ...Bg4: develop and pin the f3-knight.',
  ),
  'tarrasch-defence/tarr-schara': B(
    'Develop fast: ...Qe7 or ...Qb6, ...O-O-O and the d-file.',
    'Your c5-bishop aims at f2 – ...Ng4 adds a second attacker.',
    'You’re a pawn down: keep the initiative.',
  ),
  'tarrasch-defence/tarr-dxc5': B(
    'The d4-pawn gives you space: ...Nc6, ...Nf6 and ...Bxc5.',
    'After cxb6 axb6, your a8-rook hits the a4-knight down the open a-file.',
  ),
  'ragozin/rag-qa4': B(
    '...Bd6 and ...e5: free your game in the centre.',
    '...a6 stops Nb5 and prepares ...dxc4 and ...b5.',
    '...Bxc3 only when it damages White’s structure.',
  ),
  'ragozin/rag-vienna': B(
    '...Qa5 hits c3 and the g5-bishop at once.',
    'Then ...Nbd7 and ...O-O – get the king safe before Bb5+ ideas.',
    'White’s c3- and a2-pawns are weak – target them once you’re castled.',
  ),
  'chigorin/chig-nf3': B(
    '...O-O-O and ...exd4: pile up on the d-file.',
    '...Bb4+ and ...Nge7: develop with tempo.',
    'White’s doubled f-pawns leave the kingside loose.',
  ),
  'chigorin/chig-cxd5': B(
    '...O-O, ...Bf5 and ...Rd8: develop and use the d-file.',
    '...Qa5 and ...Na5 hit the c3-pawn and the queenside.',
  ),
  'two-knights-defence/tkd-ng5': B(
    '...Bd6 hits the e5-knight; ...Qc7 adds another attacker.',
    '...O-O and ...Rb8: the lead in development is your compensation.',
  ),
  'two-knights-defence/tkd-d4': B(
    '...Be6 and ...O-O-O: get the king away from the e-file.',
    'Return material at the right moment rather than hold everything.',
  ),
  'two-knights-defence/tkd-traxler': B(
    'Keep checking: ...Qh4+ brings the queen into the attack.',
    'White’s king is in the open – every tempo counts, so don’t stop to grab pawns.',
  ),
  'open-ruy/or-qe2': B(
    '...bxc4 first, then ...Qd7 to hold d5.',
    'If d5 falls, give it back for activity – your pieces are well placed.',
  ),
  'schliemann/sch-d4': B(
    'Keep the extra piece: develop fast with ...Nf6 and ...Be6.',
    'Get the king safe with ...Nf6 or ...g6 – White’s chances are Qh5+ and open lines.',
  ),
  'schliemann/sch-exf5': B(
    '...c5 kicks the d4-knight.',
    '...d5 and ...Bd6: the bishop pair and the centre are yours.',
    'Win back f5 with ...Bxf5 once the d-pawn has moved.',
  ),
  'schliemann/v-schliemann-d3': B(
    '...O-O: your f8-rook on the half-open f-file hits f2.',
    '...Bg4 and ...Qe8–h5: build up on the kingside.',
  ),
  'old-indian/oi-nf3-bg4': B(
    '...O-O and ...Qc7: hold e5 solidly.',
    '...Bxf3 when it takes a defender away from d4.',
    'If White closes the centre with d4–d5, ...c5 or ...Nc5 give queenside play.',
  ),
  'old-indian/oi-dxe5': B(
    '...c6 and ...Kc7: without queens your king is safe and active.',
    '...Nc5 and ...a5: a strong knight square.',
  ),
  'nimzowitsch-defence/nim-e5': B(
    '...Nf6 and ...O-O: finish development.',
    '...d6 keeps the e5-knight solid; if f4, it goes to g6 or c6.',
  ),
  'nimzowitsch-defence/nim-nc3': B(
    'Hold the e4-pawn with ...Nf6 and ...Bf5.',
    'Catch up in development – White is ahead.',
  ),
  'nimzowitsch-defence/v-nimzowitsch-d5': B(
    '...f6: break White’s e5-pawn.',
    '...Nf5 and the c6-knight put pressure on d4.',
  ),
  'elephant-gambit/ele-nxe5': B(
    '...Qxg2 wins a pawn and hits the h1-rook.',
    'Your king on e7 is exposed: ...Nf6 and ...Kd8 tuck it away.',
  ),
  'elephant-gambit/ele-bd6': B(
    '...Re8 and ...Bf5 support the e4-pawn.',
    '...Nbd7–b6 hits the c4-bishop and the d5-pawn.',
  ),
  'anti-english/ae-closed': B(
    '...Nf6 and ...O-O, then kingside play with ...f4 or ...g5.',
    '...a5 slows White’s b4.',
    '...Be6 and ...Qd7 aim at h3 and the g2-bishop.',
  ),
  'anti-english/v-anti-english-bb4': B(
    '...h6 kicks the g5-knight and keeps e4 safe.',
    'Target White’s doubled c-pawns: ...Na5 and ...d6.',
  ),
};
