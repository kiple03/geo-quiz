import { useMemo } from 'react';
import { useRoughGenerator } from '../../ui/useRoughGenerator';

/** A square's side, px on screen, and the squares across the part that repeats. */
const SQUARE = 9;
const ACROSS = 4;
const SIZE = SQUARE * ACROSS;

/** The dark squares' corners. */
const DARK = Array.from({ length: ACROSS * ACROSS }, (_, i) => [
  i % ACROSS,
  Math.floor(i / ACROSS),
]).filter(([x, y]) => (x + y) % 2 === 0);

/** The goal's checkered flag, its dark squares hatched by hand; plain ones until Rough.js is there. */
function GoalChecks({ id }: { id: string }) {
  const generator = useRoughGenerator();
  const drawn = useMemo(
    () =>
      generator &&
      DARK.flatMap(([x, y], i) =>
        generator.toPaths(
          generator.rectangle(x * SQUARE + 0.2, y * SQUARE + 0.2, SQUARE - 0.4, SQUARE - 0.4, {
            seed: (i + 1) * 7,
            roughness: 0.55,
            bowing: 0.6,
            fill: 'ink',
            fillStyle: 'hachure',
            hachureGap: 2.1,
            hachureAngle: -45,
          }),
        ),
      )
        .map(({ d }) => d)
        .join(''),
    [generator],
  );
  return (
    <pattern
      id={id}
      className="overland-checks"
      patternUnits="userSpaceOnUse"
      width={SIZE}
      height={SIZE}
    >
      <rect className="overland-checks-ground" width={SIZE} height={SIZE} />
      {drawn ? (
        <path className="overland-checks-ink" d={drawn} />
      ) : (
        <path
          className="overland-checks-plain"
          d={DARK.map(
            ([x, y]) => `M${x * SQUARE} ${y * SQUARE}h${SQUARE}v${SQUARE}h-${SQUARE}z`,
          ).join('')}
        />
      )}
    </pattern>
  );
}

export default GoalChecks;
