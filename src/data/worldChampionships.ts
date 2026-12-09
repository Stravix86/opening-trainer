/**
 * Every World Championship match from 1886 to 2024, plus the 1948 and 2007 title tournaments.
 * Game scores come from the Lichess "World Championships" studies (1886–2018) and the official
 * Lichess broadcasts (2021, 2023, 2024); only moves and game details are kept. They are served
 * from public/wc/<id>.json and loaded when you open a match. The notes are written for this site.
 */
export interface WcMatch {
  id: string;
  year: string;
  /** The two players (or the field, for tournaments), as shown in the list. */
  title: string;
  place: string;
  champion: string;
  tournament?: boolean;
  note: string;
  /** Number of games in public/wc/<id>.json. */
  n: number;
}

export interface WcGame {
  r: string;
  d?: string;
  w: string;
  b: string;
  res: string;
  eco?: string;
  op?: string;
  /** Rapid or blitz tie-break game. */
  tb?: boolean;
  m: string;
}

const m = (id: string, year: string, title: string, place: string, champion: string, note: string, tournament = false): WcMatch => ({ id, year, title, place, champion, note, tournament, n: COUNTS[id] ?? 0 });
const COUNTS: Record<string, number> = {'1886': 20, '1889': 17, '1890': 19, '1892': 23, '1894': 19, '1896': 17, '1907': 15, '1908': 16, '1910a': 10, '1910b': 11, '1921': 14, '1927': 34, '1929': 25, '1934': 26, '1935': 30, '1937': 25, '1948': 50, '1951': 24, '1954': 24, '1957': 22, '1958': 23, '1960': 21, '1961': 21, '1963': 22, '1966': 24, '1969': 23, '1972': 21, '1978': 32, '1981': 18, '1984': 48, '1985': 24, '1986': 24, '1987': 24, '1990': 24, '1993': 20, '1995': 18, '2000': 15, '2004': 14, '2006': 16, '2007': 56, '2008': 11, '2010': 12, '2012': 16, '2013': 10, '2014': 11, '2016': 16, '2018': 15, '2021': 11, '2023': 18, '2024': 14};

export const WC_MATCHES: WcMatch[] = [
  m('1886', '1886', 'Steinitz – Zukertort', 'New York, St Louis, New Orleans', 'Steinitz', 'The first match billed as a World Championship. Zukertort started strongly, but Steinitz came back from 1–4 down to win clearly.'),
  m('1889', '1889', 'Steinitz – Chigorin', 'Havana', 'Steinitz', 'Steinitz’s careful, principled play against Chigorin’s energetic piece play.'),
  m('1890', '1890–91', 'Steinitz – Gunsberg', 'New York', 'Steinitz', 'A close match against a solid challenger; Steinitz won by two points.'),
  m('1892', '1892', 'Steinitz – Chigorin', 'Havana', 'Steinitz', 'The rematch ended with a famous blunder: in the last game Chigorin, close to winning, overlooked a mate in two.'),
  m('1894', '1894', 'Steinitz – Lasker', 'New York, Philadelphia, Montreal', 'Lasker', 'The young Emanuel Lasker took the title from the veteran Steinitz. He would hold it for 27 years.'),
  m('1896', '1896–97', 'Lasker – Steinitz', 'Moscow', 'Lasker', 'The rematch. Lasker won convincingly.'),
  m('1907', '1907', 'Lasker – Marshall', 'USA', 'Lasker', 'Against the great attacker Frank Marshall, Lasker did not lose a single game.'),
  m('1908', '1908', 'Lasker – Tarrasch', 'Düsseldorf, Munich', 'Lasker', 'Two rivals with very different ideas about chess. Lasker’s practical approach won clearly.'),
  m('1910a', '1910', 'Lasker – Schlechter', 'Vienna, Berlin', 'Lasker', 'Schlechter was within reach of the title, but Lasker won the last game to level the match 5–5 and stay champion.'),
  m('1910b', '1910', 'Lasker – Janowski', 'Berlin', 'Lasker', 'A one-sided match: Janowski did not win a game.'),
  m('1921', '1921', 'Lasker – Capablanca', 'Havana', 'Capablanca', 'Capablanca took the title without losing a game.'),
  m('1927', '1927', 'Capablanca – Alekhine', 'Buenos Aires', 'Alekhine', 'A 34-game marathon. Alekhine’s deep preparation and fighting spirit beat the seemingly unbeatable Capablanca.'),
  m('1929', '1929', 'Alekhine – Bogoljubov', 'Germany, Netherlands', 'Alekhine', 'Alekhine defended his title comfortably.'),
  m('1934', '1934', 'Alekhine – Bogoljubov', 'Germany', 'Alekhine', 'The rematch, with the same result.'),
  m('1935', '1935', 'Alekhine – Euwe', 'Netherlands', 'Euwe', 'A big upset: the Dutch mathematics teacher Max Euwe took the title.'),
  m('1937', '1937', 'Euwe – Alekhine', 'Netherlands', 'Alekhine', 'Alekhine won the title back. He held it until his death in 1946.'),
  m('1948', '1948', 'Title tournament', 'The Hague, Moscow', 'Botvinnik', 'With the title vacant after Alekhine’s death, FIDE held a five-player tournament. Botvinnik won it.', true),
  m('1951', '1951', 'Botvinnik – Bronstein', 'Moscow', 'Botvinnik', 'Drawn 12–12, so the champion kept his title.'),
  m('1954', '1954', 'Botvinnik – Smyslov', 'Moscow', 'Botvinnik', 'Drawn 12–12 again; Botvinnik stayed champion.'),
  m('1957', '1957', 'Botvinnik – Smyslov', 'Moscow', 'Smyslov', 'Smyslov’s smooth, harmonious style won the title.'),
  m('1958', '1958', 'Smyslov – Botvinnik', 'Moscow', 'Botvinnik', 'Botvinnik used his right to a return match and won the title back.'),
  m('1960', '1960', 'Botvinnik – Tal', 'Moscow', 'Tal', 'The 23-year-old magician from Riga swept Botvinnik away with daring attacking chess.'),
  m('1961', '1961', 'Tal – Botvinnik', 'Moscow', 'Botvinnik', 'Botvinnik prepared thoroughly for the return match and regained the title.'),
  m('1963', '1963', 'Botvinnik – Petrosian', 'Moscow', 'Petrosian', 'Petrosian, a master of prevention, took the title. There were no more return matches after this one.'),
  m('1966', '1966', 'Petrosian – Spassky', 'Moscow', 'Petrosian', 'Petrosian defended his title by a single point.'),
  m('1969', '1969', 'Petrosian – Spassky', 'Moscow', 'Spassky', 'At his second attempt, Spassky’s all-round play won the title.'),
  m('1972', '1972', 'Spassky – Fischer', 'Reykjavík', 'Fischer', 'The Match of the Century. Fischer forfeited game 2 and still won, ending 24 years of Soviet champions.'),
  m('1978', '1978', 'Karpov – Korchnoi', 'Baguio', 'Karpov', 'First to six wins. Karpov led 5–2, Korchnoi levelled at 5–5, and Karpov won the next game.'),
  m('1981', '1981', 'Karpov – Korchnoi', 'Merano', 'Karpov', 'A clear win for Karpov this time.'),
  m('1984', '1984–85', 'Karpov – Kasparov', 'Moscow', 'Karpov', 'Stopped without a result after 48 games and five months, with Karpov leading 5–3 in wins. Karpov kept the title until the restart.'),
  m('1985', '1985', 'Karpov – Kasparov', 'Moscow', 'Kasparov', 'The restart over 24 games. Kasparov, 22, became the youngest champion up to then.'),
  m('1986', '1986', 'Kasparov – Karpov', 'London, Leningrad', 'Kasparov', 'Karpov’s return match. Kasparov defended.'),
  m('1987', '1987', 'Kasparov – Karpov', 'Seville', 'Kasparov', 'Kasparov had to win the last game to tie 12–12 and keep his title – and did.'),
  m('1990', '1990', 'Kasparov – Karpov', 'New York, Lyon', 'Kasparov', 'Their fifth and last title match. Kasparov won by a point.'),
  m('1993', '1993', 'Kasparov – Short', 'London', 'Kasparov', 'Kasparov and Short broke away from FIDE to play this match. Kasparov won easily.'),
  m('1995', '1995', 'Kasparov – Anand', 'New York', 'Kasparov', 'Played high up in the World Trade Center. After eight draws Anand struck first, but Kasparov hit back hard.'),
  m('2000', '2000', 'Kasparov – Kramnik', 'London', 'Kramnik', 'Kramnik neutralised Kasparov with the Berlin Defence and won without losing a game.'),
  m('2004', '2004', 'Kramnik – Leko', 'Brissago', 'Kramnik', 'Kramnik had to win the last game to tie 7–7 and keep his title.'),
  m('2006', '2006', 'Kramnik – Topalov', 'Elista', 'Kramnik', 'This match reunified the title. It was overshadowed by a bitter dispute and a forfeit; Kramnik won the rapid tie-break.'),
  m('2007', '2007', 'Title tournament', 'Mexico City', 'Anand', 'An eight-player tournament for the title. Anand won it unbeaten.', true),
  m('2008', '2008', 'Anand – Kramnik', 'Bonn', 'Anand', 'Anand’s sharp preparation decided the match early.'),
  m('2010', '2010', 'Anand – Topalov', 'Sofia', 'Anand', 'Level going into the last game, Anand won it with Black.'),
  m('2012', '2012', 'Anand – Gelfand', 'Moscow', 'Anand', 'Tied 6–6; Anand won the rapid tie-break.'),
  m('2013', '2013', 'Anand – Carlsen', 'Chennai', 'Carlsen', 'Carlsen took the title without losing a game, often by grinding out long endgames.'),
  m('2014', '2014', 'Carlsen – Anand', 'Sochi', 'Carlsen', 'Anand’s rematch. Carlsen defended.'),
  m('2016', '2016', 'Carlsen – Karjakin', 'New York', 'Carlsen', 'Tied 6–6. Carlsen won the rapid tie-break, finishing with a queen sacrifice.'),
  m('2018', '2018', 'Carlsen – Caruana', 'London', 'Carlsen', 'All twelve classical games were drawn. Carlsen won the rapid tie-break 3–0.'),
  m('2021', '2021', 'Carlsen – Nepomniachtchi', 'Dubai', 'Carlsen', 'Game 6 lasted 136 moves, the longest in title-match history. After it Carlsen pulled away.'),
  m('2023', '2023', 'Nepomniachtchi – Ding', 'Astana', 'Ding Liren', 'With Carlsen not defending, Ding and Nepomniachtchi played for the title. Ding won the last rapid tie-break game.'),
  m('2024', '2024', 'Ding – Gukesh', 'Singapore', 'Gukesh', 'Gukesh, 18, became the youngest undisputed champion, winning the final game.'),
];
