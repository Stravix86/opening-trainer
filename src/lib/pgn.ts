import { Chess } from 'chess.js';
import { START_FEN, positionKey, type Side } from './chess.ts';

/**
 * PGN parser for repertoire files and Lichess study exports.
 * Handles multiple games (→ chapters), nested variations, {comments},
 * ;line comments, NAGs, move-number noise, custom [FEN] starts, and Lichess
 * drawing commands: [%cal Gd2d4,Re7e5] arrows and [%csl Gd5] circles.
 * Illegal moves are dropped (with a note) instead of failing the import.
 */

export interface PgnNode {
  san: string;
  comment?: string;
  shapes?: string; // compact format understood by parseShapes(): "Gd2d4 Rd5"
  nags?: number[];
  children: PgnNode[];
}

export interface PgnChapter {
  name: string;
  headers: Record<string, string>;
  fen: string; // start position
  orientation: Side;
  root: PgnNode; // san '' – its comment/shapes belong to the start position
  moveCount: number;
  errors: string[];
}

const NAG_SYMBOL: Record<string, number> = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 };
export const NAG_TEXT: Record<number, string> = { 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!' };

type Tok =
  | { t: 'header'; k: string; v: string }
  | { t: 'comment'; v: string }
  | { t: 'open' }
  | { t: 'close' }
  | { t: 'nag'; v: number }
  | { t: 'move'; v: string }
  | { t: 'result' };

function tokenize(text: string): Tok[] {
  const out: Tok[] = [];
  const s = text.replace(/\r\n?/g, '\n').replace(/^﻿/, '');
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '[') {
      const end = s.indexOf(']', i);
      const body = s.slice(i + 1, end < 0 ? s.length : end);
      const m = body.match(/^\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*$/);
      if (m) out.push({ t: 'header', k: m[1], v: m[2].replace(/\\"/g, '"') });
      i = end < 0 ? s.length : end + 1;
      continue;
    }
    if (c === '{') {
      const end = s.indexOf('}', i);
      out.push({ t: 'comment', v: s.slice(i + 1, end < 0 ? s.length : end) });
      i = end < 0 ? s.length : end + 1;
      continue;
    }
    if (c === ';') {
      const end = s.indexOf('\n', i);
      out.push({ t: 'comment', v: s.slice(i + 1, end < 0 ? s.length : end) });
      i = end < 0 ? s.length : end + 1;
      continue;
    }
    if (c === '%' && (i === 0 || s[i - 1] === '\n')) {
      const end = s.indexOf('\n', i);
      i = end < 0 ? s.length : end + 1;
      continue;
    }
    if (c === '(') {
      out.push({ t: 'open' });
      i++;
      continue;
    }
    if (c === ')') {
      out.push({ t: 'close' });
      i++;
      continue;
    }
    if (c === '$') {
      const m = s.slice(i).match(/^\$(\d+)/);
      if (m) out.push({ t: 'nag', v: +m[1] });
      i += m ? m[0].length : 1;
      continue;
    }
    // a word
    const m = s.slice(i).match(/^[^\s{}();[\]]+/);
    const w = m ? m[0] : c;
    i += w.length;
    if (/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(w)) {
      out.push({ t: 'result' });
      continue;
    }
    // strip move numbers like "12." "12..." possibly glued to the move ("12.e4")
    let word = w.replace(/^\d+\.(\.\.)?/, '').replace(/^\.+/, '');
    if (!word) continue;
    if (/^\d+$/.test(word)) continue;
    const ann = word.match(/(!!|\?\?|!\?|\?!|!|\?)$/);
    if (ann) word = word.slice(0, -ann[0].length);
    word = word.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O').replace(/[+#]+$/, '');
    if (word) out.push({ t: 'move', v: word });
    if (ann) out.push({ t: 'nag', v: NAG_SYMBOL[ann[0]] });
  }
  return out;
}

/** Pull [%cal]/[%csl] commands out of a comment and drop engine/clock tags. */
export function splitComment(raw: string): { text: string; shapes: string } {
  const shapes: string[] = [];
  let text = raw.replace(/\[%(cal|csl)\s+([^\]]*)\]/g, (_m, _k, list: string) => {
    for (const item of list.split(',')) {
      const t = item.trim();
      if (/^[GRBY]([a-h][1-8]){1,2}$/.test(t)) shapes.push(t);
    }
    return ' ';
  });
  text = text.replace(/\[%[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  return { text, shapes: shapes.join(' ') };
}

function addComment(n: PgnNode, raw: string) {
  const { text, shapes } = splitComment(raw);
  if (text) n.comment = n.comment ? `${n.comment} ${text}` : text;
  if (shapes) n.shapes = n.shapes ? `${n.shapes} ${shapes}` : shapes;
}

interface RawGame {
  headers: Record<string, string>;
  root: PgnNode;
}

function splitGames(tokens: Tok[]): RawGame[] {
  const games: RawGame[] = [];
  let cur: RawGame | null = null;
  let sawMoves = false;
  let last!: PgnNode;
  let prev: PgnNode | null = null;
  let stack: { last: PgnNode; prev: PgnNode | null }[] = [];
  let pendingPre: string | null = null;
  let justOpened = false;

  const start = () => {
    cur = { headers: {}, root: { san: '', children: [] } };
    games.push(cur);
    last = cur.root;
    prev = null;
    stack = [];
    sawMoves = false;
    pendingPre = null;
  };

  for (const tk of tokens) {
    if (tk.t === 'header') {
      if (!cur || sawMoves) start();
      cur!.headers[tk.k] = tk.v;
      continue;
    }
    if (!cur) start();
    switch (tk.t) {
      case 'result':
        sawMoves = true;
        // A result ends the game; the next header (or move) starts a new one.
        if (stack.length === 0) cur = null;
        break;
      case 'move': {
        sawMoves = true;
        const node: PgnNode = { san: tk.v, children: [] };
        if (pendingPre) {
          addComment(node, pendingPre);
          pendingPre = null;
        }
        last.children.push(node);
        prev = last;
        last = node;
        justOpened = false;
        break;
      }
      case 'comment':
        if (justOpened) pendingPre = pendingPre ? `${pendingPre} ${tk.v}` : tk.v;
        else addComment(last, tk.v);
        break;
      case 'nag':
        (last.nags ??= []).push(tk.v);
        break;
      case 'open':
        stack.push({ last, prev });
        if (prev) last = prev;
        justOpened = true;
        break;
      case 'close': {
        const f = stack.pop();
        if (f) {
          last = f.last;
          prev = f.prev;
        }
        justOpened = false;
        pendingPre = null;
        break;
      }
    }
  }
  return games.filter((g) => g.root.children.length || Object.keys(g.headers).length || g.root.comment);
}

/** Replay a raw tree with chess.js: normalise SAN, drop illegal moves, merge duplicates. */
function validate(raw: PgnNode, fen: string, errors: string[]): { root: PgnNode; count: number } {
  let count = 0;
  const walk = (src: PgnNode, dst: PgnNode, pos: string, path: string[]) => {
    for (const child of src.children) {
      const c = new Chess(pos);
      let san: string;
      try {
        san = c.move(child.san).san;
      } catch {
        if (errors.length < 20) errors.push(`Skipped illegal move “${child.san}” after ${path.length ? path.join(' ') : 'the start'}`);
        continue;
      }
      let node = dst.children.find((x) => x.san === san);
      if (!node) {
        node = { san, children: [], comment: child.comment, shapes: child.shapes, nags: child.nags };
        dst.children.push(node);
        count++;
      }
      walk(child, node, c.fen(), [...path, san]);
    }
  };
  const root: PgnNode = { san: '', children: [], comment: raw.comment, shapes: raw.shapes };
  walk(raw, root, fen, []);
  return { root, count };
}

export function parsePgn(text: string): PgnChapter[] {
  const games = splitGames(tokenize(text));
  return games.map((g, i) => {
    const errors: string[] = [];
    let fen = START_FEN;
    if (g.headers.FEN) {
      try {
        fen = new Chess(g.headers.FEN).fen();
      } catch {
        errors.push('The [FEN] header is invalid; the chapter starts from the normal position.');
      }
    }
    const { root, count } = validate(g.root, fen, errors);
    const h = g.headers;
    let name = h.ChapterName || '';
    if (!name && h.Event && h.StudyName && h.Event.startsWith(h.StudyName + ': ')) name = h.Event.slice(h.StudyName.length + 2);
    if (!name && h.Event && h.Event !== '?' && !/^(Casual|Rated|Live)/i.test(h.Event)) name = h.Event;
    if (!name && h.White && h.Black && h.White !== '?') name = `${h.White} – ${h.Black}`;
    if (!name) name = `Chapter ${i + 1}`;
    const orientation: Side = (h.Orientation ?? '').toLowerCase() === 'black' ? 'b' : 'w';
    return { name, headers: h, fen, orientation, root, moveCount: count, errors };
  });
}

/** Name for a whole import, e.g. the Lichess StudyName or the first Event. */
export function guessStudyName(chs: PgnChapter[], fileName?: string): string {
  const h = chs[0]?.headers ?? {};
  if (h.StudyName) return h.StudyName;
  if (chs.length > 1 && h.Event?.includes(': ')) return h.Event.split(': ')[0];
  if (fileName) return fileName.replace(/\.pgn$/i, '');
  return chs.length === 1 ? chs[0].name : 'Imported PGN';
}

export function isStandardStart(fen: string) {
  return positionKey(fen) === positionKey(START_FEN);
}

/** All root-to-leaf SAN lines. */
export function treeLines(root: PgnNode): string[][] {
  const out: string[][] = [];
  const walk = (n: PgnNode, p: string[]) => {
    if (!n.children.length) {
      if (p.length) out.push(p);
      return;
    }
    n.children.forEach((c) => walk(c, [...p, c.san]));
  };
  walk(root, []);
  return out;
}

export function countNodes(root: PgnNode): { moves: number; comments: number; shapes: number } {
  let moves = 0,
    comments = 0,
    shapes = 0;
  const walk = (n: PgnNode) => {
    if (n.comment) comments++;
    if (n.shapes) shapes++;
    n.children.forEach((c) => {
      moves++;
      walk(c);
    });
  };
  walk(root);
  return { moves, comments, shapes };
}
