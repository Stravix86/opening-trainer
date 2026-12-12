import type { Side } from './chess';
import type { Game } from './games';
import { href, movesParam } from './router';

/** Who played a game, so the analysis board can show the names beside the board. */
export interface GameInfo {
  white: string;
  black: string;
  wr?: number;
  br?: number;
  /** '1-0', '0-1' or '1/2-1/2'. */
  res?: string;
  /** The opening, as the site named it. */
  op?: string;
}

/** A link that opens a whole game on the analysis board, with the players' names. */
export function analysisLink(sans: string[], side: Side, info?: GameInfo): string {
  return href('/analysis', {
    moves: movesParam(sans) || undefined,
    side,
    white: info?.white,
    black: info?.black,
    wr: info?.wr ? String(info.wr) : undefined,
    br: info?.br ? String(info.br) : undefined,
    res: info?.res,
    op: info?.op,
  });
}

/** The same for an online game, seen from the player `me`. */
export function gameLink(g: Game, me: string): string {
  const mine = g.color === 'w';
  const res = g.score === 0.5 ? '1/2-1/2' : (g.score === 1) === mine ? '1-0' : '0-1';
  return analysisLink(g.moves ? g.moves.split(' ') : g.sans, g.color, {
    white: mine ? me : g.opponent,
    black: mine ? g.opponent : me,
    wr: mine ? g.rating : g.opponentRating,
    br: mine ? g.opponentRating : g.rating,
    res,
    op: g.opening.replace(/\.\.\..*$/, '').trim(), // Chess.com names can end in the moves, e.g. "...7.Bb5 Bd6"
  });
}

export function readGameInfo(q: URLSearchParams): GameInfo | null {
  const white = q.get('white');
  const black = q.get('black');
  if (!white || !black) return null;
  const num = (k: string) => (/^\d+$/.test(q.get(k) ?? '') ? Number(q.get(k)) : undefined);
  const res = q.get('res') ?? undefined;
  return { white, black, wr: num('wr'), br: num('br'), res: res && ['1-0', '0-1', '1/2-1/2'].includes(res) ? res : undefined, op: q.get('op') ?? undefined };
}

/** Query keys to drop when the board no longer shows that game. */
export const NO_GAME = { white: undefined, black: undefined, wr: undefined, br: undefined, res: undefined, op: undefined };
