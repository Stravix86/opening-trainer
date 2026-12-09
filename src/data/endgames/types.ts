import type { Side } from '../../lib/chess';

export type EgCategory = 'pawn' | 'rook' | 'minor' | 'queen' | 'mate' | 'principles';
export type EgLevel = 1 | 2 | 3;

/** One move in a guided section. Moves by the learner are interactive; the others are played for them. */
export interface EgStep {
  san: string;
  /** Shown after the move: why it works / what it does. */
  text?: string;
  /** Arrows and circles after the move, e.g. "Ge2e4 Rd6". */
  shapes?: string;
  /** Shown before the learner's move when they ask for a hint (and in guided mode). */
  hint?: string;
  /** Other moves that are just as good here – accepted, then the main move is played instead. */
  also?: string[];
  /** Typical mistakes with a specific explanation. */
  wrong?: Record<string, string>;
}

/** A guided, interactive position. */
export interface EgSection {
  id: string;
  title: string;
  fen: string;
  intro: string;
  shapes?: string;
  /** What the learner achieves with correct play (checked against the tablebase). */
  goal: 'win' | 'draw';
  /** The learner's side (default: the side to move). */
  learner?: Side;
  steps: EgStep[];
  outro?: string;
  outroShapes?: string;
  /** More than 7 pieces: verified with Stockfish instead of the tablebase. */
  verify?: 'engine';
}

/**
 * Practice against perfect defence (the tablebase).
 * mate: give checkmate · promote: queen the pawn and stay winning ·
 * win: win all the opponent's material · hold: keep the draw for `moves` moves.
 */
export type DrillGoal = 'mate' | 'promote' | 'win' | 'hold';
export interface EgDrill {
  id: string;
  title: string;
  fen: string;
  goal: DrillGoal;
  prompt: string;
  hint?: string;
  hintShapes?: string;
  /** hold: moves to survive; mate/promote/win: move limit (default generous). */
  moves?: number;
}

export interface EgTopic {
  id: string;
  title: string;
  category: EgCategory;
  level: EgLevel;
  /** Position on the learning path (1 = foundations … 4 = advanced). */
  stage: 1 | 2 | 3 | 4;
  summary: string;
  learn: string[];
  /** When the idea applies – and when it doesn't. */
  when: string;
  whenNot?: string;
  sections: EgSection[];
  drills: EgDrill[];
  sources: string[];
  related?: string[];
}

export const CATEGORY_LABEL: Record<EgCategory, string> = {
  pawn: 'Pawn endgames',
  rook: 'Rook endgames',
  minor: 'Minor pieces',
  queen: 'Queen endgames',
  mate: 'Basic checkmates',
  principles: 'Principles & plans',
};
export const LEVEL_LABEL: Record<EgLevel, string> = { 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced' };
export const STAGE_LABEL: Record<1 | 2 | 3 | 4, { title: string; about: string }> = {
  1: { title: 'Foundations', about: 'Basic mates, the king as a fighting piece, the square, key squares and the opposition.' },
  2: { title: 'Core pawn technique', about: 'Distant opposition, outflanking, shouldering, races, breakthroughs and passed pawns.' },
  3: { title: 'Rook & piece endings', about: 'Cutting off the king, Philidor and Lucena, active rooks, the seventh rank, minor pieces and queens.' },
  4: { title: 'Advanced ideas', about: 'Triangulation, corresponding squares, reserve tempi, fortresses and the bishop + knight mate.' },
};
