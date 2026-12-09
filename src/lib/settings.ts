import { useSyncExternalStore } from 'react';

/** Display preferences, kept in this browser. The eval-bar switch itself lives in engine.ts. */
export interface Settings {
  boardTheme: BoardTheme;
  pieceSet: PieceSet;
  /** Also show the eval bar on puzzles and endgame drills (it gives the answers away). */
  evalEverywhere: boolean;
  coordinates: boolean;
  /** Dots on the squares a picked-up piece can go to. */
  moveDots: boolean;
  highlightLast: boolean;
  animation: 'off' | 'fast' | 'normal' | 'slow';
  /** How quickly the opponent answers in lessons. */
  replySpeed: 'fast' | 'normal' | 'slow';
  scheme: 'system' | 'light' | 'dark';
  /** Master sound switch, and volume 0–1. */
  sound: boolean;
  volume: number;
  /** Wooden knocks when pieces move and capture. */
  boardSounds: boolean;
  /** Chimes for right and wrong moves, solved puzzles and finished lessons. */
  feedbackSounds: boolean;
}

export type BoardTheme = 'brown' | 'blue' | 'green' | 'grey' | 'purple' | 'sand' | 'teal';
export type PieceSet = 'cburnett' | 'merida' | 'chessnut' | 'fantasy' | 'celtic' | 'spatial' | 'papercut';

export const BOARD_THEMES: { id: BoardTheme; label: string; light: string; dark: string }[] = [
  { id: 'brown', label: 'Brown', light: '#f0d9b5', dark: '#b58863' },
  { id: 'blue', label: 'Blue', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'green', label: 'Green', light: '#ffffdd', dark: '#86a666' },
  { id: 'grey', label: 'Grey', light: '#dcdcdc', dark: '#a3a3a3' },
  { id: 'purple', label: 'Purple', light: '#e9e1f2', dark: '#9d8bb5' },
  { id: 'sand', label: 'Sand', light: '#f3e7cf', dark: '#c9a66b' },
  { id: 'teal', label: 'Teal', light: '#e2efea', dark: '#6f9e94' },
];

export const PIECE_SETS: { id: PieceSet; label: string; credit: string; license: string }[] = [
  { id: 'cburnett', label: 'Cburnett', credit: 'Colin M.L. Burnett', license: 'GPLv2+' },
  { id: 'merida', label: 'Merida', credit: 'Armando Hernandez Marroquin', license: 'GPLv2+' },
  { id: 'chessnut', label: 'Chessnut', credit: 'Alexis Luengas', license: 'Apache 2.0' },
  { id: 'fantasy', label: 'Fantasy', credit: 'Maurizio Monge', license: 'MIT' },
  { id: 'celtic', label: 'Celtic', credit: 'Maurizio Monge', license: 'MIT' },
  { id: 'spatial', label: 'Spatial', credit: 'Maurizio Monge', license: 'MIT' },
  { id: 'papercut', label: 'Papercut', credit: 'Nikolay Anzarov', license: 'CC BY 4.0' },
];

export const DEFAULT_SETTINGS: Settings = {
  boardTheme: 'brown',
  pieceSet: 'cburnett',
  evalEverywhere: false,
  coordinates: true,
  moveDots: true,
  highlightLast: true,
  animation: 'normal',
  replySpeed: 'normal',
  scheme: 'system',
  sound: true,
  volume: 0.7,
  boardSounds: true,
  feedbackSounds: true,
};

export const ANIMATION_MS: Record<Settings['animation'], number> = { off: 0, fast: 120, normal: 200, slow: 350 };
/** Multiplier for the opponent's reply delay in lessons. */
export const REPLY_FACTOR: Record<Settings['replySpeed'], number> = { fast: 0.45, normal: 1, slow: 1.8 };

/** Multiply the opponent's reply delays by this. */
export const replyFactor = () => REPLY_FACTOR[current.replySpeed];

const KEY = 'ot.settings';
let current: Settings = read();
const subs = new Set<() => void>();

function read(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Settings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function getSettings(): Settings {
  return current;
}

export function setSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* ignore */
  }
  applySettings();
  subs.forEach((f) => f());
}

export function resetSettings() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  current = { ...DEFAULT_SETTINGS };
  applySettings();
  subs.forEach((f) => f());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => current,
  );
}

/** Board colours, piece set and colour scheme are plain CSS hooks on <html>. */
export function applySettings() {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.dataset.board = current.boardTheme;
  html.dataset.pieces = current.pieceSet;
  if (current.scheme === 'system') delete html.dataset.scheme;
  else html.dataset.scheme = current.scheme;
}

// Another tab changed the settings.
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    current = read();
    applySettings();
    subs.forEach((f) => f());
  });

applySettings();
