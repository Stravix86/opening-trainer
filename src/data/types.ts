import type { Side } from '../lib/chess';

export interface Source {
  id: string;
  title: string;
  author?: string;
  publisher?: string;
  url?: string;
  kind: 'book' | 'web';
  note?: string;
}

/** Editorial 1–5 ratings. These are judgements, not statistics. */
export interface Ratings {
  theory: number; // how much you must memorize (5 = a lot)
  difficulty: number; // how hard the ideas are to learn (5 = hard)
  straightforward: number; // how easy it is to find good moves over the board (5 = very)
  popularity: number; // estimate only – the UI prefers real game counts
  surprise: number; // how likely an opponent is unprepared (5 = very)
}

export type StyleId = 'gambit' | 'solid' | 'aggressive' | 'tactical' | 'positional' | 'dynamic' | 'risky' | 'rare' | 'system';

export interface Variation {
  id: string;
  name: string;
  eco: string;
  moves: string; // SAN from the initial position
  summary: string;
  ratings: Ratings;
  tags: string[];
  chapter?: string; // lesson chapter id that teaches it
  styles?: StyleId[];
}

export interface Opening {
  id: string;
  name: string;
  eco: string;
  side: Side; // the side that chooses this opening
  family: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  moves: string; // defining moves
  summary: string;
  ideas: string[];
  variations: Variation[];
  sources: string[];
}

export interface LessonStep {
  san: string;
  text?: string;
  shapes?: string; // see parseShapes()
}

export interface LessonChapter {
  id: string;
  title: string;
  intro: string;
  /** Number of plies played automatically before the lesson starts asking. */
  skip?: number;
  steps: LessonStep[];
  plans: { white: string[]; black: string[] };
  watchOut?: string;
  sources: string[];
}

export interface Lesson {
  openingId: string;
  intro: string;
  introShapes?: string;
  chapters: LessonChapter[];
}
