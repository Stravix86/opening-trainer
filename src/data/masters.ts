/** Players whose public Chess.com games power the "Play like a master" section. */
export interface Master {
  handle: string; // Chess.com username (lowercase)
  name: string;
  title: string;
  style: string; // short editorial note on their reputation
  wiki?: string; // English Wikipedia article, used for the photo
}

export const MASTERS: Master[] = [
  { handle: 'magnuscarlsen', wiki: 'Magnus_Carlsen', name: 'Magnus Carlsen', title: 'GM', style: 'World No. 1 for over a decade; universal style, famous for grinding small edges.' },
  { handle: 'hikaru', wiki: 'Hikaru_Nakamura', name: 'Hikaru Nakamura', title: 'GM', style: 'Blitz and bullet legend; huge online opening variety.' },
  { handle: 'fabianocaruana', wiki: 'Fabiano_Caruana', name: 'Fabiano Caruana', title: 'GM', style: 'Deeply prepared classical player; principled main lines.' },
  { handle: 'gukeshdommaraju', wiki: 'Gukesh_Dommaraju', name: 'Gukesh D', title: 'GM', style: 'World Champion (2024); fighting, well-prepared openings.' },
  { handle: 'rpragchess', wiki: 'Rameshbabu_Praggnanandhaa', name: 'Praggnanandhaa R', title: 'GM', style: 'Ambitious and concrete; strong in sharp positions.' },
  { handle: 'firouzja2003', wiki: 'Alireza_Firouzja', name: 'Alireza Firouzja', title: 'GM', style: 'Aggressive, fast, loves dynamic imbalances.' },
  { handle: 'anishgiri', wiki: 'Anish_Giri', name: 'Anish Giri', title: 'GM', style: 'Theory expert; solid and very hard to beat.' },
  { handle: 'levonaronian', wiki: 'Levon_Aronian', name: 'Levon Aronian', title: 'GM', style: 'Creative and imaginative; original ideas early.' },
  { handle: 'lachesisq', wiki: 'Ian_Nepomniachtchi', name: 'Ian Nepomniachtchi', title: 'GM', style: 'Very quick, sharp and well prepared.' },
  { handle: 'gmwso', wiki: 'Wesley_So', name: 'Wesley So', title: 'GM', style: 'Classical, solid technique; Chess960 champion.' },
  { handle: 'nihalsarin', wiki: 'Nihal_Sarin', name: 'Nihal Sarin', title: 'GM', style: 'Online speed-chess star with an intuitive style.' },
  { handle: 'dinabelenkaya', wiki: 'Dina_Belenkaya', name: 'Dina Belenkaya', title: 'WGM', style: 'Popular streamer; practical, attacking choices.' },
  { handle: 'gothamchess', wiki: 'Levy_Rozman', name: 'Levy Rozman', title: 'IM', style: 'Educator; plays and explains many popular club openings.' },
  { handle: 'fins0905', wiki: 'John_Bartholomew_(chess_player)', name: 'John Bartholomew', title: 'IM', style: 'Educator; clear, principled repertoire well suited to improvers.' },
];
