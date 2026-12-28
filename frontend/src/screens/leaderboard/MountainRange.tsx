import { useId, useMemo, type CSSProperties } from 'react';
import { seededRng } from '../../game/engine/random';
import { worldGames } from '../../game/games';
import Ink from '../../ui/Ink';
import { IslandMark } from '../../ui/Island';
import { useNarrow } from '../../ui/useNarrow';
import { engraveMountain } from './scenes/engraving';
import './MountainRange.css';

interface Drawing {
  width: number;
  height: number;
  /** Where the ground is. */
  base: number;
  /** Each mountain in turn. */
  heights: readonly number[];
  halfWidths: readonly number[];
  far: { count: number; height: number; halfWidth: number };
}

const WIDE: Drawing = {
  width: 1100,
  height: 294,
  base: 290,
  heights: [196, 180, 204, 186],
  halfWidths: [190, 178, 196, 176],
  far: { count: 15, height: 70, halfWidth: 70 },
};
const PHONE: Drawing = {
  width: 366,
  height: 178,
  base: 174,
  heights: [112, 104, 116, 106],
  halfWidths: [62, 58, 62, 56],
  far: { count: 9, height: 37, halfWidth: 34 },
};

function engraveRange({ width, base, heights, halfWidths, far }: Drawing) {
  const rng = seededRng(88);
  const step = width / worldGames.length;
  return {
    far: Array.from({ length: far.count }, (_, i) =>
      engraveMountain(
        300 + i,
        (i + 0.4) * (width / far.count) + rng() * 20,
        base,
        far.height * (1 + rng()),
        far.halfWidth + rng() * 30,
      ),
    ),
    mountains: worldGames.map((game, i) => {
      const height = heights[i % heights.length];
      const x = (i + 0.5) * step;
      const drawn = engraveMountain(
        21 + i * 17,
        x,
        base,
        height,
        halfWidths[i % halfWidths.length],
      );
      return { game, x, height, drawn };
    }),
  };
}

/** Back to front: every second mountain stands over its neighbours' feet. */
const inDepth = <T,>(mountains: readonly T[]) => [
  ...mountains.filter((_, i) => i % 2 === 1),
  ...mountains.filter((_, i) => i % 2 === 0),
];

/**
 * One landscape with a mountain for every game on the world's countries, in the home page's
 * colours, and on top of each who is 1st on its world board (ADR 0063); the player's own name on
 * gold. A picture of the cards below, so it is hidden from screen readers.
 */
function MountainRange({
  leaders,
}: {
  /** By game id: who is 1st, and whether that is the player. None while loading or on an empty board. */
  leaders: ReadonlyMap<string, { username: string; you: boolean }>;
}) {
  const clip = useId();
  const drawing = useNarrow() ? PHONE : WIDE;
  const { width, height, base } = drawing;
  const { far, mountains } = useMemo(() => engraveRange(drawing), [drawing]);
  return (
    <div
      className="mountain-range"
      style={{ '--mountains': worldGames.length } as CSSProperties}
      aria-hidden="true"
    >
      <div className="mountain-range-picture">
        <svg viewBox={`0 0 ${width} ${height}`} focusable="false">
          <g className="mountain-far">
            {far.map(({ area, strokes, outline }, i) => (
              <g key={i}>
                <path className="mountain-paper" d={area} />
                <path className="mountain-strokes" d={strokes} />
                <path className="mountain-outline" d={outline} />
              </g>
            ))}
          </g>
          {inDepth(mountains).map(({ game, drawn }) => (
            <g key={game.id} style={{ fill: `var(--rich-${game.tint})` }}>
              <path d={drawn.area} />
              <clipPath id={`${clip}${game.id}`}>
                <path d={drawn.area} />
              </clipPath>
              <path
                className="mountain-strokes"
                clipPath={`url(#${clip}${game.id})`}
                d={drawn.strokes}
              />
              <path className="mountain-ridge" d={drawn.ridge} />
              <path className="mountain-outline" d={drawn.outline} />
            </g>
          ))}
          <path className="mountain-outline" d={`M-14 ${base}H${width + 8}`} />
        </svg>
        {mountains.map(({ game, x, height: high }) => {
          const leader = leaders.get(game.id);
          return (
            leader && (
              <div
                key={game.id}
                className="mountain-leader"
                style={{
                  left: `${(100 * x) / width}%`,
                  bottom: `${(100 * (height - base + high)) / height}%`,
                }}
              >
                <IslandMark name={leader.username} />
                <span className={leader.you ? 'mountain-name ink-holder' : 'mountain-name'}>
                  {leader.you && <Ink kind="word" seed={9} />}
                  <span className="mountain-name-text">{leader.username}</span>
                </span>
              </div>
            )
          );
        })}
      </div>
      <div className="mountain-games">
        {worldGames.map((game) => (
          <span key={game.id}>{game.title}</span>
        ))}
      </div>
    </div>
  );
}

export default MountainRange;
