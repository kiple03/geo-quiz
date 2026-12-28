import type { CSSProperties, ReactNode } from 'react';
import type { RankedGameId } from '../../game/games';
import './HillScene.css';
import { BASE, FAR_LEFT, PLACE_X } from './scenes/layout';
import { pictures } from './scenes/pictures';
import './scenes/scenes.css';
import { Behind, Ground } from './scenes/Surroundings';

const VIEW = `${FAR_LEFT + 10} -44 920 216`;

/**
 * The hills of a board's top three (`children`) in the game's own country (ADR 0063): its
 * globes, balloons, monuments or ships stand at the sides, and come in once the hills have
 * risen: the ships sail in, the rest rises. It stays while another board of the game is shown,
 * so they come in once. For wide screens; a phone has the picture beside the title.
 */
function HillScene({ game, children }: { game: RankedGameId; children: ReactNode }) {
  const { Thing, beside: things, atSea = false } = pictures[game];
  const beside = (
    <g className={atSea ? 'scene-sails-in' : 'scene-rises'}>
      {things.map(({ place, x, size, lift = 0 }, i) => (
        <g
          key={x}
          className="scene-beside"
          style={{ '--i': i, '--from': x < 230 ? '-60px' : '60px' } as CSSProperties}
        >
          <g
            transform={`translate(${x - PLACE_X[place] * size} ${BASE - BASE * size - lift}) scale(${size})`}
          >
            <Thing place={place} />
          </g>
        </g>
      ))}
    </g>
  );
  return (
    <div className="hill-scene">
      <svg viewBox={VIEW} aria-hidden="true" focusable="false">
        <Behind game={game} wide />
        {!atSea && beside}
      </svg>
      <div className="hill-scene-hills">{children}</div>
      <svg className="hill-scene-front" viewBox={VIEW} aria-hidden="true" focusable="false">
        {atSea && beside}
        <Ground game={game} />
      </svg>
    </div>
  );
}

export default HillScene;
