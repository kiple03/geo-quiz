import { BASE, PLACE_SIZE, PLACE_X, f, type Place } from './layout';

/** Each ship's masts: where, and how high of the highest. */
const MASTS = [
  [
    [-34, 0.8],
    [0, 1],
    [34, 0.76],
  ],
  [
    [-20, 0.84],
    [14, 1],
  ],
  [[0, 1]],
] as const;
/** Half the hull's length. */
const HULLS = [62, 44, 30] as const;
const PORTS = [8, 5, 3] as const;
/** Three sails a mast: from where down it, how high (parts of the mast), how wide. */
const SAILS = [
  [0.12, 0.2, 17],
  [0.35, 0.24, 24],
  [0.62, 0.3, 30],
] as const;

/** Flags: a ship under sail, with a mast for each better place. */
export default function Ship({ place }: { place: Place }) {
  const k = PLACE_SIZE[place];
  const hull = HULLS[place];
  const deck = -15 * k - 6;
  const wide = place === 2 ? 1.15 : 1;

  const sail = (x: number, y: number, w: number, h: number) =>
    `M${f(x - w / 2)} ${f(y)}h${f(w)}q${f(5 * k + 2)} ${f(h / 2)} ${f(w * 0.06)} ${f(h)}` +
    `q${f(-w * 0.56)} ${f(-h * 0.28)} ${f(-w * 1.12)} 0q${f(5 * k + 2)} ${f(-h / 2)} ${f(w * 0.06)} ${f(-h)}z`;
  const side =
    `M${f(-hull - 5)} ${f(deck - 9 * k)}h${f(hull * 0.34)}v${f(8 * k)}H${f(hull * 0.7)}l${f(hull * 0.36)} ${f(-5 * k)}` +
    `Q${f(hull * 0.9)} 0 ${f(hull * 0.72)} 4H${f(-hull * 0.8)}Q${-hull} -4 ${f(-hull - 5)} ${f(deck - 9 * k)}z`;

  return (
    <g transform={`translate(${PLACE_X[place]} ${BASE - 4})`}>
      {MASTS[place].map(([x, part]) => {
        const top = -134 * k * part;
        const length = deck - top;
        return (
          <g key={x}>
            <path className="scene-line" d={`M${x} ${f(deck)}V${f(top)}`} />
            {SAILS.map(([from, high, across]) => {
              const y = top + length * from;
              const w = across * wide;
              const h = length * high;
              const folds = [0.62, 0.7, 0.78, 0.86, 0.94].map(
                (q) =>
                  `M${f(x - w / 2 + w * q)} ${f(y + 1)}q${f(3 * k)} ${f(h * 0.4)} 1 ${f(h * 0.82)}`,
              );
              return (
                <g key={from}>
                  <path className="scene-pale" d={sail(x, y, w, h)} />
                  <path className="scene-stroke" d={folds.join('')} />
                  <path className="scene-line" d={sail(x, y, w, h)} />
                </g>
              );
            })}
            {part < 1 && (
              <path className="scene-rich scene-line" d={`M${x} ${f(top)}q7-3 13 1q-6 2-13 4z`} />
            )}
            <path
              className="scene-line scene-thin"
              d={`M${x} ${f(top + 5)}L${f(x + hull * 0.38)} ${f(deck)}M${x} ${f(top + 5)}L${f(x - hull * 0.38)} ${f(deck)}`}
            />
          </g>
        );
      })}
      <path className="scene-line" d={`M${hull} ${f(deck - 1)}l${f(20 * k)} ${f(-11 * k)}`} />
      <path className="scene-rich" d={side} />
      <path
        className="scene-stroke"
        d={[0.3, 0.55, 0.8]
          .map((q) => `M${f(-hull * 0.93)} ${f(deck * (1 - q))}H${f(hull * 0.88)}`)
          .join('')}
      />
      {Array.from({ length: PORTS[place] }, (_, i) => (
        <rect
          key={i}
          className="scene-ink"
          x={-hull * 0.62 + (i * hull * 1.2) / (PORTS[place] - 0.5)}
          y={deck * 0.62}
          width="4"
          height="4"
        />
      ))}
      <path className="scene-line" d={side} />
    </g>
  );
}
