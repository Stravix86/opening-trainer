import { Chess } from 'chess.js';
import type { Side } from './chess';

/**
 * A master game that reached the end of a lesson line, from the Lichess Masters database
 * (explorer.lichess.ovh). Fetched only when a learner finishes a line, one request for the
 * position and one for the game, and cached for a month so we don't ask twice.
 */
export interface ModelGame {
  id: string;
  white: string;
  black: string;
  whiteElo?: number;
  blackElo?: number;
  year?: number;
  event?: string;
  /** 'w' | 'b' | null (draw) */
  winner: Side | null;
  sans: string[];
}

const KEY = 'ot.modelGames.v1';
const MONTH = 30 * 24 * 3600 * 1000;
type Entry = { t: number; g: ModelGame | null };

function readCache(): Record<string, Entry> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}
function writeCache(k: string, g: ModelGame | null) {
  try {
    const all = readCache();
    all[k] = { t: Date.now(), g };
    const keys = Object.keys(all).sort((a, b) => all[a].t - all[b].t);
    while (keys.length > 120) delete all[keys.shift()!];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full – fine */
  }
}

const inflight = new Map<string, Promise<ModelGame | null>>();

/** Short display name: "Carlsen, M." → "Carlsen". */
export const surname = (n: string) => n.split(',')[0].trim();

export function cachedModelGame(line: string[], side: Side): ModelGame | null | undefined {
  const e = readCache()[`${side}|${line.join(' ')}`];
  return e && Date.now() - e.t < MONTH ? e.g : undefined;
}

export function fetchModelGame(line: string[], side: Side): Promise<ModelGame | null> {
  const k = `${side}|${line.join(' ')}`;
  const hit = cachedModelGame(line, side);
  if (hit !== undefined) return Promise.resolve(hit);
  const running = inflight.get(k);
  if (running) return running;
  const p = load(line, side).then((g) => {
    writeCache(k, g);
    return g;
  });
  inflight.set(k, p);
  p.finally(() => inflight.delete(k)).catch(() => {});
  return p;
}

async function load(line: string[], side: Side): Promise<ModelGame | null> {
  const c = new Chess();
  const uci: string[] = [];
  for (const s of line) {
    const m = c.move(s);
    uci.push(m.from + m.to + (m.promotion ?? ''));
  }
  const res = await fetch(`https://explorer.lichess.ovh/masters?moves=0&topGames=15&play=${uci.join(',')}`);
  if (!res.ok) throw new Error(res.status === 429 ? 'The Lichess explorer is busy. Try again in a minute.' : `Lichess returned an error (${res.status}).`);
  const j = await res.json();
  type Top = { id: string; winner: 'white' | 'black' | null; white: { name: string; rating: number }; black: { name: string; rating: number }; year: number };
  const tops: Top[] = j.topGames ?? [];
  if (!tops.length) return null;
  // A win for your side shows the plans working; otherwise the strongest game.
  const mine = side === 'w' ? 'white' : 'black';
  const pick = tops.find((t) => t.winner === mine) ?? tops.find((t) => t.winner) ?? tops[0];
  const pgnRes = await fetch(`https://explorer.lichess.ovh/masters/pgn/${pick.id}`);
  if (!pgnRes.ok) throw new Error(`Lichess returned an error (${pgnRes.status}).`);
  const pgn = await pgnRes.text();
  const g = new Chess();
  g.loadPgn(pgn);
  const sans = g.history();
  // The database is by position, so the game may have got there by another move order (fine).
  if (sans.length < line.length) return null;
  const tag = (t: string) => pgn.match(new RegExp(`\\[${t} "([^"]*)"\\]`))?.[1];
  return {
    id: pick.id,
    white: pick.white.name,
    black: pick.black.name,
    whiteElo: pick.white.rating,
    blackElo: pick.black.rating,
    year: pick.year,
    event: tag('Event'),
    winner: pick.winner === 'white' ? 'w' : pick.winner === 'black' ? 'b' : null,
    sans,
  };
}

/** The ply at which the game reached the lesson's final position (handles transpositions). */
export function plyOfPosition(sans: string[], line: string[]): number {
  const target = new Chess();
  for (const s of line) target.move(s);
  const board = target.fen().split(' ').slice(0, 2).join(' ');
  const c = new Chess();
  for (let i = 0; i < sans.length; i++) {
    if (c.fen().split(' ').slice(0, 2).join(' ') === board) return i;
    c.move(sans[i]);
  }
  return line.length;
}
