import type { CSSProperties, ReactNode } from 'react';
import type { HomeTile } from '../../game/modes/tiles';
import './HillScene.css';
import { BASE, FAR_LEFT, PLACE_X, type Place } from './scenes/layout';
import SceneThing from './scenes/SceneThing';
import './scenes/scenes.css';
import { Behind, Ground } from './scenes/Surroundings';

/** A thing beside the hills: which, where its middle is, how large, how far off the ground. */
interface Beside {
  place: Place;
  x: number;
  size: number;
  lift?: number;
}

/** The hills are in the middle, about from 0 to 460; the drawing goes from -230 to 690. */
const BESIDE: Readonly<Record<string, readonly Beside[]>> = {
  country: [
    { place: 1, x: -160, size: 0.8 },
    { place: 0, x: 600, size: 0.82 },
  ],
  fill: [
    { place: 1, x: -165, size: 0.85, lift: 12 },
    { place: 2, x: -62, size: 0.6, lift: 62 },
    { place: 0, x: 612, size: 0.78, lift: 12 },
    { place: 2, x: 517, size: 0.56, lift: 74 },
  ],
  capitals: [
    { place: 2, x: -165, size: 0.9 },
    { place: 1, x: -72, size: 0.72 },
    { place: 0, x: 600, size: 0.8 },
  ],
  flags: [
    { place: 0, x: -150, size: 0.72 },
    { place: 2, x: 520, size: 0.6 },
    { place: 1, x: 620, size: 0.68 },
  ],
  areas: [
    { place: 1, x: -160, size: 0.85 },
    { place: 2, x: -78, size: 0.8 },
    { place: 0, x: 600, size: 0.8 },
  ],
};

const VIEW = `${FAR_LEFT + 10} -44 920 216`;

/**
 * The hills of a board's top three (`children`) in the game's own country (ADR 0063): its
 * globes, balloons, monuments or ships stand at the sides, and come in once the hills have
 * risen: the ships sail in, the rest rises. It stays while another board of the game is shown,
 * so they come in once. For wide screens; a phone has the picture beside the title.
 */
function HillScene({ game, children }: { game: HomeTile['id']; children: ReactNode }) {
  // Ships are in the water, so in front of the hills' feet.
  const atSea = game === 'flags';
  const beside = (
    <g className={atSea ? 'scene-sails-in' : 'scene-rises'}>
      {(BESIDE[game] ?? []).map(({ place, x, size, lift = 0 }, i) => (
        <g
          key={x}
          className="scene-beside"
          style={{ '--i': i, '--from': x < 230 ? '-60px' : '60px' } as CSSProperties}
        >
          <g
            transform={`translate(${x - PLACE_X[place] * size} ${BASE - BASE * size - lift}) scale(${size})`}
          >
            <SceneThing game={game} place={place} />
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
