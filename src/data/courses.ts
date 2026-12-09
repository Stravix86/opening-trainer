import type { Side } from '../lib/chess';

/**
 * Free opening studies on Lichess written by titled players. Every entry was checked on
 * lichess.org (study exists and is public, author account and title as shown by Lichess)
 * in December 2026. Nothing from the studies is copied here: the app links to them and,
 * when the learner asks, fetches the PGN from Lichess in their own browser.
 * Sources for finding them: Lichess "Staff picks" (lichess.org/study/staff-picks) and the
 * community list "Cool Lichess Studies List" by CyberShredder on the Lichess blog.
 */
export interface Course {
  /** Lichess study id. */
  id: string;
  title: string;
  /** Display name of the author. */
  author: string;
  authorTitle: 'GM' | 'IM' | 'FM' | 'NM';
  /** Lichess account that owns the study. */
  account: string;
  side: Side;
  /** Related openings in our library. */
  openings: string[];
  kind: 'repertoire' | 'mainline' | 'answer' | 'ideas' | 'weapon';
  about: string;
  staffPick?: boolean;
  /** The author has turned off PGN downloads – it can only be read on Lichess. */
  noDownload?: boolean;
}

export const COURSE_KIND: Record<Course['kind'], { label: string; common: boolean; note?: string }> = {
  repertoire: { label: 'Full repertoire', common: true },
  mainline: { label: 'Main-line deep dive', common: true },
  answer: { label: 'How to face it', common: true },
  ideas: { label: 'Model games & ideas', common: true },
  weapon: { label: 'Surprise weapon', common: false, note: 'Sharp or trappy lines – fun to know, but you’ll meet them less often than main lines.' },
};

export const COURSES: Course[] = [
  // ---------- 1.e4 e5 ----------
  { id: 'y3pA7acH', title: 'Four Knights Scotch – full repertoire', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'w', openings: ['four-knights', 'scotch'], kind: 'repertoire', about: 'A complete White repertoire with the Scotch Four Knights, analysed by a grandmaster.' },
  { id: 'b9PURAHh', title: 'Attack the Berlin Defence with 5.Re1', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'w', openings: ['ruy-lopez'], kind: 'mainline', about: 'How to meet the Berlin – one of Black’s most solid answers to the Ruy Lopez – with 5.Re1.' },
  { id: 'lhXXWY59', title: 'Refute the Spanish sidelines – part 1', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'w', openings: ['ruy-lopez', 'schliemann'], kind: 'answer', about: 'What to do when Black leaves the Ruy Lopez main lines early.' },
  { id: 'S0dA6tbO', title: 'Exchange Ruy Lopez with 5.Nc3', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'w', openings: ['ruy-lopez'], kind: 'mainline', about: 'The Exchange Variation of the Ruy Lopez with the less-explored 5.Nc3.' },
  { id: 'udExyu0p', title: 'The Danish Gambit – how to answer it', author: 'Daniel Naroditsky', authorTitle: 'GM', account: 'RebeccaHarris', side: 'b', openings: ['danish'], kind: 'answer', staffPick: true, about: 'How Black should handle the Danish Gambit, by the late GM Daniel Naroditsky.' },
  { id: 'whCVdUeM', title: 'Stafford Gambit traps', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'b', openings: ['stafford', 'petroff'], kind: 'weapon', staffPick: true, about: 'Ten short chapters on the traps that made the Stafford famous. Strong opponents know the antidotes.' },
  { id: 'dmFRkAD0', title: 'Chess tactics in the Evans Gambit', author: 'Monkey_King', authorTitle: 'IM', account: 'Monkey_King', side: 'w', openings: ['italian'], kind: 'weapon', about: 'Typical tactics in the Evans Gambit, a sharp branch of the Italian Game.' },

  // ---------- Sicilian ----------
  { id: 'UYLsUjvy', title: 'Anti-Sicilian repertoire', author: 'Mr_Penings', authorTitle: 'FM', account: 'Mr_Penings', side: 'w', openings: ['sicilian'], kind: 'repertoire', about: 'A White repertoire against the Sicilian that avoids the heaviest Open Sicilian theory.' },
  { id: 'IJgECEGB', title: 'Smash the Sicilian with Bb5+ – full repertoire', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'w', openings: ['sicilian', 'rossolimo'], kind: 'repertoire', about: 'A grandmaster’s White repertoire against the Sicilian built around an early Bb5(+).' },
  { id: 'A1odpWyJ', title: 'Sicilian Najdorf repertoire', author: 'Mr_Penings', authorTitle: 'FM', account: 'Mr_Penings', side: 'b', openings: ['sicilian'], kind: 'repertoire', about: 'Main lines and sidelines of the Najdorf for Black, with a sample game.' },
  { id: '1D1HCJEb', title: 'Sicilian Kan repertoire', author: 'Mr_Penings', authorTitle: 'FM', account: 'Mr_Penings', side: 'b', openings: ['sicilian'], kind: 'repertoire', about: 'Seventeen chapters: the Kan’s main ideas plus answers to White’s sidelines such as the Closed Sicilian.' },
  { id: 'VV8eF6Ge', title: 'Hyper-Accelerated Dragon repertoire', author: 'Mr_Penings', authorTitle: 'FM', account: 'Mr_Penings', side: 'b', openings: ['sicilian'], kind: 'repertoire', about: 'A full Black repertoire with 1…c5 and an early …g6 – 28 chapters, sidelines included.' },
  { id: 'HuH83D2b', title: 'Sveshnikov Sicilian – key games', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'b', openings: ['sicilian'], kind: 'ideas', about: 'Model games that show the typical plans of the Sveshnikov.', noDownload: true },
  { id: 'uE08LkiK', title: 'Crush the Najdorf! 6.Rg1', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'w', openings: ['sicilian'], kind: 'weapon', about: 'A sharp anti-Najdorf idea, analysed in depth by a grandmaster.' },
  { id: 'HIyaIX69', title: 'Smith-Morra Gambit', author: 'Molt7n', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['smith-morra'], kind: 'repertoire', about: 'A grandmaster’s guide to the Smith-Morra Gambit against the Sicilian.' },

  // ---------- Caro-Kann & French ----------
  { id: 'PDVt7Kbh', title: 'Caro-Kann Defence repertoire', author: 'Mr_Penings', authorTitle: 'FM', account: 'Mr_Penings', side: 'b', openings: ['caro-kann'], kind: 'repertoire', staffPick: true, about: 'Twenty chapters covering White’s main tries and the sidelines, with a sample game.' },
  { id: 'fIxWpDVp', title: 'Caro-Kann repertoire', author: 'ProjectNaoki', authorTitle: 'NM', account: 'ProjectNaoki', side: 'b', openings: ['caro-kann'], kind: 'repertoire', about: 'Advance, Classical and other main lines in six compact chapters.', noDownload: true },
  { id: 'iO8MI04A', title: 'Kill the Caro-Kann – Exchange Variation', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'w', openings: ['caro-kann'], kind: 'answer', about: 'A complete White answer to the Caro-Kann with the Exchange Variation.' },
  { id: 'RHQLcFIb', title: 'How to crush the Caro-Kann', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'w', openings: ['caro-kann'], kind: 'answer', about: 'The Two Knights Variation against the Caro-Kann, with its traps and ideas.' },
  { id: 'A4EBp7Ds', title: 'French Defence repertoire', author: 'Mr_Penings', authorTitle: 'FM', account: 'Mr_Penings', side: 'b', openings: ['french'], kind: 'repertoire', about: 'Twenty-three chapters for Black: main lines, sidelines and gambit tries.' },
  { id: 'mr9g4cVe', title: 'How to play against 1.e4 – a simple, aggressive repertoire', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'b', openings: ['french'], kind: 'repertoire', about: 'A French-based answer to 1.e4, with chapters on the Exchange, the Advance and other tries.' },

  // ---------- 1.d4 for White ----------
  { id: 'x75NW8ek', title: 'The basic Catalan', author: 'Craze', authorTitle: 'GM', account: 'Craze', side: 'w', openings: ['catalan'], kind: 'mainline', staffPick: true, about: 'The Catalan’s basic set-ups and plans, explained for club players.' },
  { id: 'fMPHopuP', title: 'Catalan – classic model games (part 1)', author: 'JJPL03', authorTitle: 'IM', account: 'JJPL03', side: 'w', openings: ['catalan'], kind: 'ideas', about: 'Annotated classic games that show how the Catalan bishop and pressure work.', noDownload: true },
  { id: 'rtlaDNPK', title: 'Catalan at the Candidates', author: 'PArnaudov', authorTitle: 'GM', account: 'PArnaudov', side: 'w', openings: ['catalan'], kind: 'ideas', about: 'Top-level Catalan games from a Candidates tournament, annotated.' },
  { id: 'iDglcwYy', title: 'Learn the London System – beginner to master', author: 'blitzbullet', authorTitle: 'NM', account: 'blitzbullet', side: 'w', openings: ['london'], kind: 'repertoire', about: 'A London System repertoire written for beginners.' },
  { id: 'lvnGE5vX', title: 'London System: hidden tricks, traps and deep preparation', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'w', openings: ['london'], kind: 'mainline', about: 'The London’s typical traps and the preparation behind them.' },
  { id: 'FjGlBS9A', title: 'Destroy the Albin Counter-Gambit', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'w', openings: ['queens-gambit'], kind: 'answer', about: 'How White should meet the Albin Counter-Gambit (1.d4 d5 2.c4 e5).' },
  { id: 'inBWS4oN', title: 'Crushing the Englund Gambit', author: 'Daniel Naroditsky', authorTitle: 'GM', account: 'RebeccaHarris', side: 'w', openings: ['englund'], kind: 'answer', staffPick: true, about: 'How to punish 1.d4 e5, by the late GM Daniel Naroditsky.' },
  { id: 'h4GuSZh3', title: 'English Opening repertoire', author: 'Mr_Penings', authorTitle: 'FM', account: 'Mr_Penings', side: 'w', openings: ['english'], kind: 'repertoire', about: 'A complete White repertoire with 1.c4.' },

  // ---------- Against 1.d4 ----------
  { id: 'sJVldGJL', title: 'King’s Indian Defence repertoire', author: 'Mr_Penings', authorTitle: 'FM', account: 'Mr_Penings', side: 'b', openings: ['kings-indian'], kind: 'repertoire', about: 'Thirty chapters: the main King’s Indian lines plus White’s sidelines such as the Trompowsky.' },
  { id: 'FojeDUOp', title: 'King’s Indian repertoire', author: 'Felix Blohberger', authorTitle: 'GM', account: 'febloh', side: 'b', openings: ['kings-indian'], kind: 'repertoire', about: 'A grandmaster’s King’s Indian repertoire for Black.' },
  { id: 'ZWHbJIPd', title: 'Nimzo- and Bogo-Indian repertoire', author: 'Mr_Penings', authorTitle: 'FM', account: 'Mr_Penings', side: 'b', openings: ['nimzo-indian', 'bogo-indian'], kind: 'repertoire', staffPick: true, about: 'Thirty-one chapters: a full Black repertoire against 1.d4 with …e6 and …Bb4.' },
  { id: 'RyMmCrx8', title: 'How to play against 1.d4 – a fun, aggressive repertoire', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'b', openings: ['dutch'], kind: 'repertoire', about: 'A Dutch-based answer to 1.d4, with chapters on the London, the Jobava and typical amateur set-ups.' },
  { id: '4vV1zcXX', title: 'The 5…b5! Vienna – free course', author: 'Zig_Zag_Zug_Zwang', authorTitle: 'FM', account: 'Zig_Zag_Zug_Zwang', side: 'b', openings: ['ragozin', 'qgd'], kind: 'mainline', about: 'A sharp Queen’s Gambit line for Black, presented as a short course.', noDownload: true },
  { id: 'xTTqboc0', title: 'Beating the London System', author: 'TatoSarane', authorTitle: 'IM', account: 'TatoSarane', side: 'b', openings: ['london'], kind: 'answer', about: 'Six chapters on Black’s plans against the London, whether White plays Nf3 or Nd2 first.' },
  { id: '9pFR5c3R', title: 'Never fear the London again! (6…cxd4)', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'b', openings: ['london'], kind: 'answer', about: 'A grandmaster’s line for Black against the London System.' },
  { id: '4FloY5LS', title: 'Goodbye to the Jobava London (3…a6)', author: 'JThybo', authorTitle: 'GM', account: 'JThybo', side: 'b', openings: ['london'], kind: 'answer', about: 'How Black can sidestep the Jobava London’s early Nc3–b5 ideas.' },
  // ---------- more studies by the same titled authors (from their public study lists) ----------
  { id: 'CMzfqwGj', title: 'Starting out: the Sicilian', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'b', openings: ['sicilian'], kind: 'ideas', about: 'An introduction to the Sicilian’s structures and plans.' },
  { id: 'vx8x6xds', title: 'How to play the Kan Sicilian', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'b', openings: ['sicilian'], kind: 'repertoire', about: 'The Kan Sicilian for Black, explained by a grandmaster.' },
  { id: 'hqjnRYnF', title: 'How to play the Four Knights Sicilian', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'b', openings: ['sicilian'], kind: 'repertoire', about: 'The Four Knights Sicilian for Black.' },
  { id: 'wk4xMnOe', title: 'Facing the Anti-Sicilians', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'b', openings: ['sicilian', 'closed-sicilian', 'rossolimo'], kind: 'answer', about: 'What Black should do against White’s many ways to avoid the Open Sicilian.' },
  { id: 'ogyRAIcU', title: 'Alapin Sicilian – ideas, principles and set-ups', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['sicilian'], kind: 'repertoire', about: 'The Alapin (2.c3) – a low-theory way for White to meet the Sicilian.' },
  { id: 'zIWPyihZ', title: 'Easy Bb5 Sicilian', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['sicilian', 'rossolimo'], kind: 'repertoire', about: 'A simple White system against the Sicilian with an early Bb5.' },
  { id: 'OOwbfOir', title: 'Closed Sicilian ideas', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['closed-sicilian'], kind: 'ideas', about: 'The plans behind the Closed Sicilian.' },
  { id: '1SOH6ydy', title: 'Smith-Morra traps', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['smith-morra'], kind: 'weapon', about: 'The traps Black most often falls into in the Smith-Morra.' },
  { id: 'Hrj9G1S0', title: 'How to play the Löwenthal Sicilian', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'b', openings: ['sicilian'], kind: 'weapon', about: 'A rare, active Sicilian line for Black.' },
  { id: '4JOM4fxb', title: 'French Defence', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'b', openings: ['french'], kind: 'ideas', about: 'The French Defence for Black, explained by a grandmaster.' },
  { id: 'rNmuy5Og', title: 'How to play the new Milner-Barry Gambit', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['french'], kind: 'weapon', about: 'A gambit for White in the Advance French.' },
  { id: '8knGf4At', title: 'Vienna Opening', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['vienna'], kind: 'repertoire', about: 'The Vienna (1.e4 e5 2.Nc3) for White.' },
  { id: 'eZGUfMzw', title: 'Scotch Gambit', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['scotch', 'italian'], kind: 'weapon', about: 'An attacking White line after 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Bc4.' },
  { id: 'Dv4G2KqB', title: 'Danish Gambit', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['danish'], kind: 'weapon', about: 'The Danish Gambit from White’s side.' },
  { id: 'JC1uAj9B', title: 'How to play the Budapest Gambit', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'b', openings: ['budapest'], kind: 'weapon', about: 'A gambit answer to 1.d4 Nf6 2.c4.' },
  { id: 'rQxUK4vv', title: 'Queen’s Gambit', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'w', openings: ['queens-gambit'], kind: 'ideas', about: 'The Queen’s Gambit for White, explained by a grandmaster.' },
  { id: 'wsuLagUU', title: '6 ideas in the King’s Indian Mar del Plata', author: 'Molton', authorTitle: 'GM', account: 'Molt7n', side: 'b', openings: ['kings-indian'], kind: 'ideas', about: 'Six typical ideas from the King’s Indian main line.' },

  { id: 'COpfMSXq', title: 'Zero-theory Scandinavian', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'b', openings: ['scandinavian'], kind: 'repertoire', about: 'A low-theory Scandinavian set-up for Black.' },
  { id: 'Qa8SkViG', title: 'The 10 Scandinavian mistakes you must avoid', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'b', openings: ['scandinavian'], kind: 'ideas', about: 'Typical mistakes Scandinavian players make – and how to avoid them.' },
  { id: 'w8FPB8TI', title: 'The best 1.e4 openings for White below 1600', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'w', openings: [], kind: 'ideas', about: 'Which 1.e4 openings make sense for club players under 1600.' },
  { id: '0Ue8aUb0', title: 'A guide to the Catalan', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'w', openings: ['catalan'], kind: 'mainline', about: 'A guide to the Catalan’s main lines and plans.' },
  { id: 'AgiCDyz2', title: 'A crash course in understanding 1.d4', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'w', openings: ['queens-gambit'], kind: 'ideas', about: 'The key ideas behind 1.d4 openings.' },
  { id: 'PivSzZCh', title: 'Beating the Berlin!', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'w', openings: ['ruy-lopez'], kind: 'answer', about: 'White’s options against the Berlin Defence.' },
  { id: 'jDq60GIS', title: 'Lazy answer to the Morphy Defence in the Spanish', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'w', openings: ['ruy-lopez'], kind: 'answer', about: 'A low-theory White plan against 3…a6 in the Ruy Lopez.' },
  { id: 'YWNPiyG9', title: 'Lazy repertoire vs the French', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'w', openings: ['french'], kind: 'answer', about: 'A low-theory way for White to meet the French.' },
  { id: 'Y9kCbSps', title: 'A lazy counter to the Grünfeld', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'w', openings: ['grunfeld'], kind: 'answer', about: 'A low-theory way for White to meet the Grünfeld.' },
  { id: 'GIyIi0Jc', title: 'Basic ideas of the Nimzo-Indian', author: 'Max Illingworth', authorTitle: 'GM', account: 'Craze', side: 'b', openings: ['nimzo-indian'], kind: 'ideas', about: 'The Nimzo-Indian’s basic plans and structures.' },

  { id: 'sricX3Se', title: 'Kasparov plays the Italian!', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'w', openings: ['italian'], kind: 'ideas', about: 'Garry Kasparov’s games with the Italian Game.' },
  { id: 'htZw1cva', title: 'How to play against the Evans Gambit', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'b', openings: ['italian'], kind: 'answer', about: 'Black’s answer to the Evans Gambit.' },
  { id: 'ciGDi5e5', title: 'Crushing the Danish Gambit', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'b', openings: ['danish'], kind: 'answer', about: 'How Black can deal with the Danish Gambit.' },
  { id: 'oTHao5Rg', title: 'The amazing Petroff', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'b', openings: ['petroff'], kind: 'ideas', about: 'The Petroff Defence for Black.' },
  { id: '3CIV2vj4', title: 'Options for White vs the French', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'w', openings: ['french'], kind: 'answer', about: 'The main ways for White to meet the French Defence.' },
  { id: '4hPtCSzz', title: 'French Defence: how to crush the Wing Gambit', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'b', openings: ['french'], kind: 'answer', about: 'Black’s answer to the Wing Gambit against the French.' },
  { id: 'FErc0llB', title: 'London System – games you should know by heart', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'w', openings: ['london'], kind: 'ideas', about: 'Model London System games that show its typical plans.' },
  { id: 'KrTPdkNi', title: 'London: when Black plays an early …Nc6', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'w', openings: ['london'], kind: 'answer', about: 'How the London player handles an early …Nc6.' },
  { id: 'lJZlLoxv', title: 'London against the King’s Indian set-up', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'w', openings: ['london'], kind: 'answer', about: 'Playing the London when Black goes for a King’s Indian set-up.' },
  { id: 'jhTxTy8F', title: 'Crush the London', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'b', openings: ['london'], kind: 'answer', about: 'Ideas for Black against the London System.' },
  { id: '5I9gFhhY', title: 'Meeting the Old Benoni (1.d4 c5)', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'w', openings: ['benoni'], kind: 'answer', about: 'What White should do after 1.d4 c5.' },
  { id: '1K4nZmfW', title: 'Miniature games in the Pirc', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'b', openings: ['pirc'], kind: 'ideas', about: 'Short games that show the Pirc’s traps for both sides.' },
  { id: 'y7OYCCR4', title: 'King’s Gambit', author: 'Eric Rosen', authorTitle: 'IM', account: 'EricRosen', side: 'w', openings: ['kings-gambit'], kind: 'weapon', about: 'The King’s Gambit from White’s side.' },

  { id: 'tERmP4J9', title: 'Trompowsky – practical lesson', author: 'PArnaudov', authorTitle: 'GM', account: 'PArnaudov', side: 'w', openings: ['trompowsky'], kind: 'ideas', about: 'A practical lesson on the Trompowsky (1.d4 Nf6 2.Bg5).' },
  { id: 'DqwVSlOn', title: 'Slav lecture', author: 'PArnaudov', authorTitle: 'GM', account: 'PArnaudov', side: 'b', openings: ['slav-defence'], kind: 'ideas', about: 'A grandmaster’s lecture on the Slav Defence (part 2: study 0kIKt7M4).' },
];
