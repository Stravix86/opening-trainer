/**
 * Champions of the past and their best-known opening choices. These are
 * editorial summaries of well-documented repertoires (see each player's
 * Wikipedia article), linked to lines in this site's library – not
 * statistics from their games.
 */
export interface LegendPick {
  opening: string; // library opening id
  variation: string; // library variation id
}
export interface LegendGroup {
  slot: 'white' | 'vsE4' | 'vsD4';
  note: string;
  picks: LegendPick[];
}
export interface Legend {
  id: string;
  name: string;
  years: string;
  title: string;
  wiki: string;
  style: string;
  groups: LegendGroup[];
}

const p = (opening: string, variation: string): LegendPick => ({ opening, variation });

export const LEGENDS: Legend[] = [
  {
    id: 'morphy',
    name: 'Paul Morphy',
    years: '1837–1884',
    title: 'Unofficial world’s best player (1858)',
    wiki: 'Paul_Morphy',
    style: 'The master of rapid development and open lines; his games are still the model for attacking with all your pieces.',
    groups: [
      { slot: 'white', note: 'Open games with 1.e4 e5 – gambits and fast development.', picks: [p('italian', 'evans'), p('kings-gambit', 'kieseritzky')] },
      { slot: 'vsE4', note: 'He met 1.e4 with 1...e5 and quick, active piece play.', picks: [p('two-knights-defence', 'black-vs-pianissimo')] },
    ],
  },
  {
    id: 'capablanca',
    name: 'José Raúl Capablanca',
    years: '1888–1942',
    title: '3rd World Champion',
    wiki: 'Jos%C3%A9_Ra%C3%BAl_Capablanca',
    style: 'Famous for effortless simplicity, clear plans and endgame technique.',
    groups: [
      { slot: 'white', note: 'Classical 1.d4 and 1.e4: the Queen’s Gambit and the Ruy Lopez.', picks: [p('queens-gambit', 'qgd-exchange'), p('ruy-lopez', 'closed')] },
      { slot: 'vsD4', note: 'The solid Queen’s Gambit Declined.', picks: [p('qgd', 'qgd-tartakower')] },
    ],
  },
  {
    id: 'alekhine',
    name: 'Alexander Alekhine',
    years: '1892–1946',
    title: '4th World Champion',
    wiki: 'Alexander_Alekhine',
    style: 'A deep, combinative attacker who loved complications.',
    groups: [
      { slot: 'white', note: '1.d4 and 1.e4 main lines, always looking for the initiative.', picks: [p('queens-gambit', 'qgd-exchange'), p('ruy-lopez', 'closed')] },
      { slot: 'vsE4', note: 'The defence named after him, and the French.', picks: [p('alekhine', 'alekhine-modern'), p('french', 'winawer')] },
      { slot: 'vsD4', note: 'The Queen’s Gambit Declined.', picks: [p('qgd', 'qgd-tartakower')] },
    ],
  },
  {
    id: 'botvinnik',
    name: 'Mikhail Botvinnik',
    years: '1911–1995',
    title: '6th World Champion',
    wiki: 'Mikhail_Botvinnik',
    style: 'The scientist of Soviet chess – deep preparation and strategic clarity.',
    groups: [
      { slot: 'white', note: 'The English and the Queen’s Gambit.', picks: [p('english', 'english-reversed'), p('queens-gambit', 'qgd-exchange')] },
      { slot: 'vsE4', note: 'The French Winawer and the Caro-Kann.', picks: [p('french', 'winawer'), p('caro-kann', 'classical')] },
      { slot: 'vsD4', note: 'The Dutch Stonewall and the Slav/Semi-Slav complex.', picks: [p('dutch', 'dutch-stonewall'), p('slav-defence', 'slav-main')] },
    ],
  },
  {
    id: 'tal',
    name: 'Mikhail Tal',
    years: '1936–1992',
    title: '8th World Champion',
    wiki: 'Mikhail_Tal',
    style: 'The “Magician from Riga” – sacrifices, chaos and calculation.',
    groups: [
      { slot: 'white', note: '1.e4 and open positions where tactics decide.', picks: [p('ruy-lopez', 'closed'), p('italian', 'giuoco-d4')] },
      { slot: 'vsE4', note: 'Sharp Sicilians.', picks: [p('sicilian', 'najdorf')] },
      { slot: 'vsD4', note: 'The Modern Benoni and the King’s Indian.', picks: [p('benoni', 'benoni-classical'), p('kings-indian', 'kid-classical')] },
    ],
  },
  {
    id: 'petrosian',
    name: 'Tigran Petrosian',
    years: '1929–1984',
    title: '9th World Champion',
    wiki: 'Tigran_Petrosian',
    style: '“Iron Tigran” – prophylaxis, exchange sacrifices and near-unbeatable defence.',
    groups: [
      { slot: 'white', note: 'Flexible flank openings and the Queen’s Gambit.', picks: [p('english', 'english-symmetrical'), p('reti', 'reti-double-fianchetto')] },
      { slot: 'vsE4', note: 'The French and the Caro-Kann.', picks: [p('french', 'tarrasch'), p('caro-kann', 'classical')] },
      { slot: 'vsD4', note: 'The Queen’s Gambit Declined and the King’s Indian.', picks: [p('qgd', 'qgd-tartakower'), p('kings-indian', 'kid-classical')] },
    ],
  },
  {
    id: 'fischer',
    name: 'Bobby Fischer',
    years: '1943–2008',
    title: '11th World Champion',
    wiki: 'Bobby_Fischer',
    style: 'Crystal-clear, principled chess with a narrow, deeply prepared repertoire.',
    groups: [
      { slot: 'white', note: '“1.e4 – best by test.” The Ruy Lopez, including his Exchange Variation.', picks: [p('ruy-lopez', 'exchange'), p('ruy-lopez', 'closed')] },
      { slot: 'vsE4', note: 'The Najdorf Sicilian, almost exclusively.', picks: [p('sicilian', 'najdorf')] },
      { slot: 'vsD4', note: 'The King’s Indian and the Grünfeld.', picks: [p('kings-indian', 'kid-classical'), p('grunfeld', 'grunfeld-exchange')] },
    ],
  },
  {
    id: 'karpov',
    name: 'Anatoly Karpov',
    years: 'born 1951',
    title: '12th World Champion',
    wiki: 'Anatoly_Karpov',
    style: 'The boa constrictor – small advantages squeezed with flawless technique.',
    groups: [
      { slot: 'white', note: '1.e4 with the Ruy Lopez, later 1.d4 and the Catalan.', picks: [p('ruy-lopez', 'closed'), p('catalan', 'open-catalan')] },
      { slot: 'vsE4', note: 'The Caro-Kann and the Petrov.', picks: [p('caro-kann', 'classical'), p('petroff', 'petroff-classical')] },
      { slot: 'vsD4', note: 'The Queen’s Indian and the Queen’s Gambit Declined.', picks: [p('queens-indian', 'qid-fianchetto'), p('qgd', 'qgd-tartakower')] },
    ],
  },
  {
    id: 'kasparov',
    name: 'Garry Kasparov',
    years: 'born 1963',
    title: '13th World Champion',
    wiki: 'Garry_Kasparov',
    style: 'Dynamic, aggressive and incredibly well prepared – the initiative above all.',
    groups: [
      { slot: 'white', note: 'The Queen’s Gambit, and the Scotch he brought back to top level.', picks: [p('queens-gambit', 'qgd-exchange'), p('scotch', 'scotch-classical')] },
      { slot: 'vsE4', note: 'The Najdorf and the Scheveningen.', picks: [p('sicilian', 'najdorf'), p('sicilian', 'scheveningen')] },
      { slot: 'vsD4', note: 'The King’s Indian and the Grünfeld.', picks: [p('kings-indian', 'kid-classical'), p('grunfeld', 'grunfeld-russian')] },
    ],
  },
  {
    id: 'kramnik',
    name: 'Vladimir Kramnik',
    years: 'born 1975',
    title: '14th World Champion',
    wiki: 'Vladimir_Kramnik',
    style: 'Deep positional understanding; made the Berlin Defence famous.',
    groups: [
      { slot: 'white', note: 'The Catalan and 1.Nf3.', picks: [p('catalan', 'open-catalan'), p('reti', 'reti-double-fianchetto')] },
      { slot: 'vsE4', note: 'The Petrov – and the Berlin, found on the Ruy Lopez page.', picks: [p('petroff', 'petroff-classical')] },
      { slot: 'vsD4', note: 'The Queen’s Gambit Declined and the Slav.', picks: [p('qgd', 'qgd-tartakower'), p('slav-defence', 'slav-main')] },
    ],
  },
  {
    id: 'anand',
    name: 'Viswanathan Anand',
    years: 'born 1969',
    title: '15th World Champion',
    wiki: 'Viswanathan_Anand',
    style: 'Lightning-fast intuition and universal opening knowledge.',
    groups: [
      { slot: 'white', note: '1.e4 with the Ruy Lopez, later 1.d4 too.', picks: [p('ruy-lopez', 'closed'), p('queens-gambit', 'qgd-exchange')] },
      { slot: 'vsE4', note: 'The Najdorf and the Petrov; the Open Ruy earlier in his career.', picks: [p('sicilian', 'najdorf'), p('petroff', 'petroff-classical'), p('open-ruy', 'open-ruy-main')] },
      { slot: 'vsD4', note: 'The Slav and the Queen’s Gambit Declined.', picks: [p('slav-defence', 'slav-main'), p('qgd', 'qgd-tartakower')] },
    ],
  },
  {
    id: 'polgar',
    name: 'Judit Polgár',
    years: 'born 1976',
    title: 'Strongest female player in history',
    wiki: 'Judit_Polg%C3%A1r',
    style: 'Fearless attacking chess; reached world No. 8 overall.',
    groups: [
      { slot: 'white', note: '1.e4 and sharp open positions.', picks: [p('ruy-lopez', 'closed'), p('italian', 'giuoco-d4')] },
      { slot: 'vsE4', note: 'Sicilians, often the Taimanov.', picks: [p('sicilian', 'taimanov'), p('sicilian', 'najdorf')] },
      { slot: 'vsD4', note: 'The King’s Indian.', picks: [p('kings-indian', 'kid-classical')] },
    ],
  },
];
