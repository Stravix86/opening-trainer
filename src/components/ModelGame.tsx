import { useEffect, useMemo, useState } from 'react';
import { CLASSICS } from '../data/classics';
import { sideName, type Side } from '../lib/chess';
import { cachedModelGame, fetchModelGame, plyOfPosition, surname, type ModelGame } from '../lib/modelGame';
import { href, movesParam } from '../lib/router';
import { Icon, LinkButton, Spinner } from './ui';

/**
 * End of a lesson line: one whole game that went through this position, so you see where the
 * plans lead. A classic game with notes on this site comes first; otherwise the strongest
 * master game from the Lichess Masters database, preferring a win for your side.
 */
export function ModelGameCard({ line, side, openingId }: { line: string[]; side: Side; openingId: string }) {
  const classic = useMemo(() => {
    for (const g of CLASSICS) {
      if (g.openingId !== openingId) continue;
      const sans = g.moves.split(' ');
      const at = plyOfPosition(sans, line);
      if (at < sans.length) return { g, at };
    }
    return null;
  }, [line, openingId]);

  const [state, setState] = useState<{ game?: ModelGame | null; err?: string }>(() => {
    const hit = cachedModelGame(line, side);
    return hit === undefined ? {} : { game: hit };
  });
  const lineKey = line.join(' ');
  useEffect(() => {
    if (classic || state.game !== undefined) return;
    let live = true;
    fetchModelGame(line, side)
      .then((game) => live && setState({ game }))
      .catch((e) => live && setState({ game: null, err: (e as Error).message }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey, side, classic]);

  if (classic) {
    const { g } = classic;
    return (
      <div className="model-game">
        <div className="model-head">
          <Icon name="king" size={16} />
          <strong>Model game</strong>
          <span className="muted xsmall">with notes</span>
        </div>
        <p className="small no-margin">
          <b>{g.name}</b> – {g.white} vs {g.black}, {g.year}. It went through this position; replay it to see the plans played out.
        </p>
        <LinkButton size="sm" icon="play" href={`#/classics/${g.id}`}>
          Replay with notes
        </LinkButton>
      </div>
    );
  }

  if (state.game === undefined)
    return (
      <div className="model-game">
        <div className="loading-row small">
          <Spinner /> Finding a master game from this position…
        </div>
      </div>
    );
  const game = state.game;
  if (!game) return state.err ? <p className="muted xsmall">Couldn’t load a master game: {state.err}</p> : null;

  const at = plyOfPosition(game.sans, line);
  const moves = Math.ceil(game.sans.length / 2);
  const won = game.winner === side;
  const result = game.winner ? `${sideName(game.winner)} won` : 'Draw';
  return (
    <div className="model-game">
      <div className="model-head">
        <Icon name="king" size={16} />
        <strong>Model game</strong>
        <span className="muted xsmall">Lichess Masters database</span>
      </div>
      <p className="small no-margin">
        <b>
          {surname(game.white)}
          {game.whiteElo ? ` (${game.whiteElo})` : ''} – {surname(game.black)}
          {game.blackElo ? ` (${game.blackElo})` : ''}
        </b>
        {game.event ? `, ${game.event}` : ''}
        {game.year && !game.event?.includes(String(game.year)) ? ` ${game.year}` : ''}. {result} in {moves} moves{won ? ' – your side’s plans in action.' : '.'}
      </p>
      <LinkButton size="sm" icon="play" href={href('/analysis', { moves: movesParam(game.sans), at: String(at), side })}>
        Replay from here
      </LinkButton>
    </div>
  );
}
