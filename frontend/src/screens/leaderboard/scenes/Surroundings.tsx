import { seededRng } from '../../../game/engine/random';
import type { RankedGameId } from '../../../game/games';
import { engraveMountain } from './engraving';
import { BASE, FAR_LEFT, FAR_RIGHT, f } from './layout';
import { pictures } from './pictures';

const SPAN = FAR_RIGHT - FAR_LEFT;
const WAVE = `M${FAR_LEFT} ${BASE - 3}q8-5 16 0${'t16 0'.repeat(58)}`;

const HILLS = (() => {
  const rng = seededRng(61);
  return Array.from({ length: 21 }, (_, i) =>
    engraveMountain(
      700 + i,
      FAR_LEFT + i * 46 + rng() * 16,
      BASE,
      12 + rng() * 18,
      26 + rng() * 12,
    ),
  );
})();

const TREES = (() => {
  const rng = seededRng(31);
  return Array.from({ length: 52 }, (_, i) => {
    const x = f(FAR_LEFT + 5 + i * 18 + rng() * 8);
    const s = 8 + rng() * 7;
    return (
      `M${x} ${BASE}v${f(-s)}M${x} ${f(BASE - s * 0.7)}c${f(-s)} 0 ${f(-s)} ${f(-s * 1.3)} 0 ${f(-s * 1.5)}` +
      `c${f(s)} ${f(s * 0.2)} ${f(s)} ${f(s * 1.5)} 0 ${f(s * 1.5)}z`
    );
  }).join('');
})();

const RIPPLES = (() => {
  const rng = seededRng(9);
  return Array.from(
    { length: 122 },
    () => `M${f(FAR_LEFT + rng() * SPAN)} ${f(BASE + rng() * 4)}q4-3 8 0t8 0`,
  ).join('');
})();

const cloud = ([x, y]: readonly [number, number]) =>
  `M${x} ${y}h34M${x + 3} ${y}q-2-7 6-6q3-8 11-4q8-2 8 5q6 0 4 5M${x + 8} ${y + 4}h20`;
const CARD_CLOUDS = [
  [30, 50],
  [160, 22],
  [300, 34],
  [425, 66],
] as const;
/** Clear of the balloons and the hills' names. */
const WIDE_CLOUDS = [
  [-110, 24],
  [60, 4],
  [400, 0],
  [560, 20],
  [668, 60],
] as const;

/** The dash-dotted borders of the states and counties behind the signposts. */
const BORDER =
  'M-240 140C-190 124-160 152-110 138S-30 128 0 142C40 126 60 150 110 138S190 128 230 142S330 132 380 146S430 132 460 138S560 150 610 134S670 140 700 136';

const gull = ([x, y, w]: readonly [number, number, number]) =>
  `M${x} ${y}q${w * 0.6}-5 ${w} 0q${w * 0.6}-5 ${w} 0`;
const CARD_GULLS = [
  [160, 34, 7],
  [176, 46, 5],
  [300, 30, 7],
] as const;
/** Clear of the hills' names. */
const WIDE_GULLS = [
  [-118, 30, 7],
  [-102, 42, 5],
  [520, 24, 7],
] as const;

interface SurroundingsProps {
  game: RankedGameId;
  /** The whole width, behind the hills of the top three. */
  wide?: boolean;
}

/** What is behind a game's things: hills and clouds, trees, a border, or gulls. */
export function Behind({ game, wide = false }: SurroundingsProps) {
  const { behind } = pictures[game];
  if (behind === 'trees') return <path className="scene-rich scene-line scene-far" d={TREES} />;
  if (behind === 'border') return <path className="scene-outline scene-border" d={BORDER} />;
  if (behind === 'gulls') {
    return (
      <path className="scene-stroke" d={(wide ? WIDE_GULLS : CARD_GULLS).map(gull).join('')} />
    );
  }
  if (behind !== 'hills') return null;
  return (
    <>
      {!wide && (
        <g className="scene-far">
          {HILLS.map(({ area, strokes, outline }, i) => (
            <g key={i}>
              <path className="scene-rich" d={area} />
              <path className="scene-stroke" d={strokes} />
              <path className="scene-outline" d={outline} />
            </g>
          ))}
        </g>
      )}
      <path className="scene-cloud" d={(wide ? WIDE_CLOUDS : CARD_CLOUDS).map(cloud).join('')} />
    </>
  );
}

/** What they stand on, in front: the ground, or the sea with its waves. */
export function Ground({ game }: SurroundingsProps) {
  if (!pictures[game].atSea) {
    return <path className="scene-outline" d={`M${FAR_LEFT} ${BASE}H${FAR_RIGHT}`} />;
  }
  return (
    <>
      <path className="scene-tint" d={`${WAVE}V180H${FAR_LEFT}z`} />
      <path className="scene-outline" d={WAVE} />
      <path className="scene-stroke" d={RIPPLES} />
    </>
  );
}
