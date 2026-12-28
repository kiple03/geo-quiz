import type { RankedGameId } from '../../../game/games';
import { BASE, HEIGHT, PLACES, PLACE_SIZE, PLACE_X, WIDTH } from './layout';
import './scenes.css';
import { pictures } from './pictures';
import { Behind, Ground } from './Surroundings';

/** The 1st goes over the others where they meet, so it is drawn last. */
const DRAWN = [...PLACES].reverse();
/** How high the 1st reaches over the ground; its number goes above. */
const TOP = 136;

/**
 * A game's picture (ADR 0063): three globes, balloons, monuments or ships, as large as 1st, 2nd
 * and 3rd. On its card with its surroundings and the places' numbers; `plain` beside a board's
 * title, the things alone. Decoration: hidden from screen readers.
 */
function GamePicture({ game, plain = false }: { game: RankedGameId; plain?: boolean }) {
  const { Thing } = pictures[game];
  return (
    <svg
      className={`game-picture${plain ? ' game-picture--plain' : ''}`}
      viewBox={plain ? `20 0 420 ${HEIGHT}` : `0 0 ${WIDTH} ${HEIGHT}`}
      aria-hidden="true"
      focusable="false"
    >
      {!plain && <Behind game={game} />}
      {DRAWN.map((place) => (
        <Thing key={place} place={place} />
      ))}
      {plain ? (
        <path className="scene-outline" d={`M20 ${BASE}H440`} />
      ) : (
        <>
          <Ground game={game} />
          {PLACES.map((place) => (
            <text
              key={place}
              className="scene-place"
              x={PLACE_X[place]}
              y={BASE - TOP * PLACE_SIZE[place] - 7}
            >
              {place + 1}
            </text>
          ))}
        </>
      )}
    </svg>
  );
}

export default GamePicture;
