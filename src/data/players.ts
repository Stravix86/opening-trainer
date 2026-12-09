/**
 * English Wikipedia articles for players in the classic and World Championship games, used for
 * their photos (the article's lead image, from Wikimedia Commons). Keyed by family name.
 */
const WIKI: Record<string, string> = {
  steinitz: 'Wilhelm_Steinitz', zukertort: 'Johannes_Zukertort', chigorin: 'Mikhail_Chigorin', gunsberg: 'Isidor_Gunsberg',
  lasker: 'Emanuel_Lasker', marshall: 'Frank_Marshall_(chess_player)', tarrasch: 'Siegbert_Tarrasch', schlechter: 'Carl_Schlechter',
  janowski: 'Dawid_Janowski', capablanca: 'Jos%C3%A9_Ra%C3%BAl_Capablanca', alekhine: 'Alexander_Alekhine', bogoljubow: 'Efim_Bogoljubov',
  bogoljubov: 'Efim_Bogoljubov', euwe: 'Max_Euwe', botvinnik: 'Mikhail_Botvinnik', bronstein: 'David_Bronstein', smyslov: 'Vasily_Smyslov',
  tal: 'Mikhail_Tal', petrosian: 'Tigran_Petrosian', spassky: 'Boris_Spassky', fischer: 'Bobby_Fischer', karpov: 'Anatoly_Karpov',
  korchnoi: 'Viktor_Korchnoi', kasparov: 'Garry_Kasparov', short: 'Nigel_Short', anand: 'Viswanathan_Anand', kramnik: 'Vladimir_Kramnik',
  leko: 'Peter_Leko', topalov: 'Veselin_Topalov', gelfand: 'Boris_Gelfand', carlsen: 'Magnus_Carlsen', karjakin: 'Sergey_Karjakin',
  caruana: 'Fabiano_Caruana', nepomniachtchi: 'Ian_Nepomniachtchi', ding: 'Ding_Liren', gukesh: 'Gukesh_Dommaraju', keres: 'Paul_Keres',
  reshevsky: 'Samuel_Reshevsky', svidler: 'Peter_Svidler', morozevich: 'Alexander_Morozevich', grischuk: 'Alexander_Grischuk',
  aronian: 'Levon_Aronian', morphy: 'Paul_Morphy', anderssen: 'Adolf_Anderssen', kieseritzky: 'Lionel_Kieseritzky',
  dufresne: 'Jean_Dufresne', reti: 'Richard_R%C3%A9ti', 'réti': 'Richard_R%C3%A9ti', tartakower: 'Savielly_Tartakower',
  thomas: 'George_Alan_Thomas', levitsky: 'Stepan_Levitsky', rotlewi: 'Georg_Rotlewi', rubinstein: 'Akiba_Rubinstein',
  byrne: 'Donald_Byrne', polugaevsky: 'Lev_Polugaevsky', nezhmetdinov: 'Rashid_Nezhmetdinov', timman: 'Jan_Timman',
  bardeleben: 'Curt_von_Bardeleben', blue: 'Deep_Blue_(chess_computer)',
};

/** Wikipedia article for a player's display name ('Magnus Carlsen', 'Ding Liren', 'Gukesh D'), if known. */
export function playerWiki(name: string): string | undefined {
  if (/^Edward Lasker/.test(name)) return 'Edward_Lasker';
  if (name.includes('&')) return undefined; // consultation games
  const words = name.toLowerCase().replace(/[.,]/g, '').split(/\s+/);
  for (const w of [words[words.length - 1], words[0], ...words]) if (WIKI[w]) return WIKI[w];
  return undefined;
}
