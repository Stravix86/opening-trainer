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
  /** Site colours. */
  theme: ThemeId;
  /** Master sound switch, and volume 0–1. */
  sound: boolean;
  volume: number;
  /** Wooden knocks when pieces move and capture. */
  boardSounds: boolean;
  /** Chimes for right and wrong moves, solved puzzles and finished lessons. */
  feedbackSounds: boolean;
  /** A burst of colour for clean solves, finished lessons and achievements. */
  celebrate: boolean;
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

export type ThemeId = 'emerald' | 'ocean' | 'royal' | 'sunset' | 'rose' | 'teal' | 'classic';
type Vars = Record<string, string>;
/** accent, accent-hover, accent-soft, accent-text, bg, surface, surface-2, surface-3, border, border-strong */
const v = (a: string[]): Vars =>
  Object.fromEntries(
    ['accent', 'accent-hover', 'accent-soft', 'accent-text', 'bg', 'surface', 'surface-2', 'surface-3', 'border', 'border-strong'].map((k, i) => [`--${k}`, a[i]]),
  );

/** Colour themes. "classic" is the original look and lives in index.css (no overrides). */
export const THEMES: { id: ThemeId; label: string; swatch: [string, string]; light?: Vars; dark?: Vars }[] = [
  {
    id: 'emerald',
    label: 'Emerald',
    swatch: ['#05865c', '#34d399'],
    light: v(['#05865c', '#04704d', '#d6f5e6', '#05603f', '#f3f7f4', '#ffffff', '#ebf3ee', '#dfeae3', '#d9e5dd', '#c0d3c7']),
    dark: v(['#0c9466', '#10a974', '#0f3026', '#6ee7b7', '#0f1512', '#171e1b', '#1e2824', '#28332e', '#26302c', '#35423c']),
  },
  {
    id: 'ocean',
    label: 'Ocean',
    swatch: ['#2563eb', '#60a5fa'],
    light: v(['#2563eb', '#1d4ed8', '#dce8fe', '#1e40af', '#f3f6fb', '#ffffff', '#eaf0fa', '#dde6f5', '#d8e1f0', '#bfcde4']),
    dark: v(['#2563eb', '#3b82f6', '#16254a', '#93c5fd', '#0e131c', '#161c27', '#1d2532', '#262f3e', '#252e3c', '#344052']),
  },
  {
    id: 'royal',
    label: 'Royal',
    swatch: ['#7c3aed', '#a78bfa'],
    light: v(['#7c3aed', '#6d28d9', '#ece6fe', '#5b21b6', '#f6f4fb', '#ffffff', '#efebf9', '#e4def4', '#e0d9f1', '#cbc0e5']),
    dark: v(['#7c3aed', '#8b5cf6', '#2a1d4d', '#c4b5fd', '#13111b', '#1b1824', '#231f2f', '#2c283a', '#2b2738', '#3b354c']),
  },
  {
    id: 'sunset',
    label: 'Sunset',
    swatch: ['#c2410c', '#fb923c'],
    light: v(['#c2410c', '#9a3412', '#ffead6', '#9a3412', '#fbf6f1', '#ffffff', '#f7eee6', '#efe2d6', '#ecdfd2', '#dbc6b2']),
    dark: v(['#dc5a12', '#ea6c1f', '#3b2213', '#fdba74', '#17120e', '#201a15', '#29211b', '#332a23', '#322922', '#43372d']),
  },
  {
    id: 'rose',
    label: 'Rose',
    swatch: ['#e11d48', '#fb7185'],
    light: v(['#e11d48', '#be123c', '#ffe4e8', '#9f1239', '#fbf5f6', '#ffffff', '#f7edf0', '#efe0e5', '#ecdde2', '#dcc4cc']),
    dark: v(['#e11d48', '#f43f5e', '#3d1622', '#fda4af', '#171113', '#20181b', '#291f23', '#33282c', '#32272b', '#43353a']),
  },
  {
    id: 'teal',
    label: 'Teal',
    swatch: ['#0b7f74', '#2dd4bf'],
    light: v(['#0b7f74', '#0f6b63', '#d5f5f0', '#115e59', '#f2f7f7', '#ffffff', '#e9f3f2', '#dcebe9', '#d6e6e4', '#bdd5d2']),
    dark: v(['#0d8a80', '#0f9e92', '#0f2f2d', '#5eead4', '#0e1515', '#161e1e', '#1d2828', '#263332', '#253131', '#344241']),
  },
  { id: 'classic', label: 'Classic', swatch: ['#1f6f54', '#3fa57c'] },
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
  theme: 'emerald',
  sound: true,
  volume: 0.7,
  boardSounds: true,
  feedbackSounds: true,
  celebrate: true,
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

const darkQuery = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
let themed: string[] = [];

/** Board colours, piece set and colour scheme are CSS hooks on <html>; the colour theme sets its variables inline. */
export function applySettings() {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.dataset.board = current.boardTheme;
  html.dataset.pieces = current.pieceSet;
  if (current.scheme === 'system') delete html.dataset.scheme;
  else html.dataset.scheme = current.scheme;

  const dark = current.scheme === 'dark' || (current.scheme === 'system' && !!darkQuery?.matches);
  const theme = THEMES.find((t) => t.id === current.theme) ?? THEMES[0];
  const vars = (dark ? theme.dark : theme.light) ?? {};
  for (const k of themed) if (!(k in vars)) html.style.removeProperty(k);
  for (const [k, val] of Object.entries(vars)) html.style.setProperty(k, val);
  themed = Object.keys(vars);
  html.dataset.theme = theme.id;
  // Phone browser bar colour follows the page background.
  const bg = getComputedStyle(html).getPropertyValue('--bg').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
}
darkQuery?.addEventListener?.('change', () => applySettings());

// Another tab changed the settings.
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    current = read();
    applySettings();
    subs.forEach((f) => f());
  });

applySettings();
