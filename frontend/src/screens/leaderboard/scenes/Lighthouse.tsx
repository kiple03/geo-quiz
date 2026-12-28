import Engraved from './Engraved';
import { BASE, f, PLACE_SIZE, PLACE_X, type Place } from './layout';

/** Where the tower ends and the gallery begins, over the water at 0. */
const TOP = -94;
/** How wide the tower is, from its middle: at its foot and at the gallery. */
const TOWERS = [
  { foot: 17, top: 10.5 },
  { foot: 17, top: 10.5 },
  { foot: 21, top: 13 },
] as const;
/** The light bands round the towers of the 1st and the 3rd, from and to. */
const BANDS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [-30, -46],
    [-62, -78],
  ],
  [],
  [[-40, -66]],
];
const ROCK = 'M-40 2L-35-8L-25-9L-18-16L-4-14L14-16L22-11L33-9L42 2z';
const WIDE_ROCK = 'M-34 2L-29-7L-20-10L-14-15L12-15L26-12L52-13L62-6L68 2z';

/** Outlines: a lighthouse on its rock, another for each place; the 1st's is lit. */
export default function Lighthouse({ place }: { place: Place }) {
  const { foot, top } = TOWERS[place];
  const halfAt = (y: number) => f(foot + (top - foot) * ((y + 14) / (TOP + 14)));
  const railing = Array.from(
    { length: 9 },
    (_, i) => `M${f(-top - 4 + (i * (2 * top + 8)) / 8)} ${TOP - 5}v-7`,
  );
  const house = place === 1;
  return (
    <g
      transform={`translate(${PLACE_X[place]} ${BASE - 5}) scale(${(PLACE_SIZE[place] * 0.96).toFixed(3)})`}
    >
      {place === 0 && (
        <path className="scene-pale scene-beam" d="M0-106L-92-128V-92zM0-106L92-128V-92z" />
      )}
      {house && <KeepersHouse />}
      <Engraved
        pale={house}
        d={`M${-foot}-12L${-top} ${TOP}H${top}L${foot}-12z`}
        x={-foot}
        y={TOP}
        width={2 * foot}
        height={82}
        from={0.62}
      />
      {BANDS[place].map(([low, high]) => (
        <Engraved
          key={low}
          pale
          d={`M-${halfAt(low)} ${low}L-${halfAt(high)} ${high}H${halfAt(high)}L${halfAt(low)} ${low}z`}
          x={-Number(halfAt(low))}
          y={high}
          width={2 * Number(halfAt(low))}
          height={low - high}
          from={0.62}
        />
      ))}
      <path
        className="scene-ink"
        d="M-5-12v-9a5 5 0 0 1 10 0v9zM-2.6-52v-5a2.6 2.6 0 0 1 5.2 0v5zM-2.6-72v-5a2.6 2.6 0 0 1 5.2 0v5z"
      />
      <Engraved
        d={`M${-top} ${TOP}L${-top - 5} ${TOP - 5}H${top + 5}L${top} ${TOP}z`}
        x={-top - 5}
        y={TOP - 5}
        width={2 * top + 10}
        height={5}
      />
      <path
        className="scene-stroke"
        d={`${railing.join('')}M${-top - 4} ${TOP - 12}h${2 * top + 8}`}
      />
      {/* The lantern, its lamp and its dome. */}
      <path className="scene-pale" d="M-7.5-99v-17h15v17z" />
      <path className="scene-stroke" d="M-7.5-99v-17h15v17zM-2.5-99v-17M2.5-99v-17M-7.5-107h15" />
      <circle className="scene-ink" cy={-107} r={3} />
      <Engraved
        d="M-10-116C-9-127-3-129 0-130C3-129 9-127 10-116z"
        x={-10}
        y={-130}
        width={20}
        height={14}
        from={0.58}
      />
      <path className="scene-line" d="M0-130v-7" />
      <circle className="scene-rich scene-line" cy={-131} r={1.9} />
      <Engraved d={house ? WIDE_ROCK : ROCK} x={-40} y={-16} width={house ? 108 : 82} height={18} />
      <path className="scene-stroke" d="M-26-8l4 6M-9-13l3 8M14-14l-3 7M26-8l3 5" />
    </g>
  );
}

/** Beside the 2nd's tower. */
function KeepersHouse() {
  return (
    <>
      <Engraved pale d="M20-34h34v22h-34z" x={20} y={-34} width={34} height={22} from={0.55} />
      <Engraved d="M15-33L25-50H49L59-33z" x={15} y={-50} width={44} height={17} />
      <Engraved d="M42-60h6v12h-6z" x={42} y={-60} width={6} height={12} from={0.5} />
      <path className="scene-stroke" d="M27-12v-13h7v13M41-27h7v7h-7zM44.5-27v7" />
    </>
  );
}
