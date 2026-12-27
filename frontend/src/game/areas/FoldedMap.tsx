import { useId } from 'react';
import { AREA_TINTS, type AreaCountry, type FoldedPart } from '../../data/areas';
import { useFoldedMaps } from '../../data/areasData';
import './FoldedMap.css';

/** Each country's map: its size as in folded.json, here too so its room is kept while it loads. */
const SIZES = {
  no: { width: 172, height: 212, folds: 3 },
  us: { width: 306, height: 212, folds: 4 },
};
/** How far a fold's edges lie above each other, px. */
const RISE = 8;
/** The paper round the picture, as `data/areas.ts` draws it. */
const PAPER = 7;

/**
 * A country's map folded out on the table (ADR 0069), on the home tile and the start page: its
 * panels lean to and fro, light and shade by turns. Decoration.
 */
function FoldedMap({ country, className = '' }: { country: AreaCountry; className?: string }) {
  const id = useId();
  const map = useFoldedMaps()?.[country];
  const { width, height, folds } = SIZES[country];
  const panel = width / folds;
  const panels = Array.from({ length: folds }, (_, i) => i);
  /** The zigzag of the paper's upper or lower edge. */
  const edge = (y: number) =>
    Array.from({ length: folds + 1 }, (_, i) => `${i * panel} ${y + (i % 2 ? RISE : 0)}`);
  const paper = (lift = 0) =>
    `M${edge(lift).join('L')}L${edge(height + 1.4 * lift)
      .reverse()
      .join('L')}Z`;

  return (
    <svg
      className={`folded-map ${className}`.trim()}
      viewBox={`-6 -4 ${width + 12} ${height + RISE + 14}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <g id={`${id}-sheet`}>
          <rect className="folded-map-paper" width={width} height={height} />
          <g transform={`translate(${PAPER} ${PAPER})`}>
            {map?.parts.map((part, i) => (
              <Part key={i} part={part} boxed={i > 0} />
            ))}
            <rect
              className="folded-map-frame"
              width={width - 2 * PAPER}
              height={height - 2 * PAPER}
            />
          </g>
          <rect
            className="folded-map-frame folded-map-frame--thin"
            x={PAPER / 2}
            y={PAPER / 2}
            width={width - PAPER}
            height={height - PAPER}
          />
        </g>
        {panels.map((i) => (
          <clipPath key={i} id={`${id}-panel-${i}`}>
            <rect x={i * panel - 0.3} y="-1" width={panel + 0.6} height={height + 2} />
          </clipPath>
        ))}
      </defs>
      <path className="folded-map-shadow" d={paper(5)} transform="translate(4 3)" />
      {panels.map((i) => {
        const down = i % 2 === 0;
        const slope = (down ? RISE : -RISE) / panel;
        const drop = (down ? 0 : RISE) - slope * i * panel;
        return (
          <g key={i} transform={`matrix(1 ${slope} 0 1 0 ${drop})`}>
            <g clipPath={`url(#${id}-panel-${i})`}>
              <use href={`#${id}-sheet`} />
              <rect
                className={down ? 'folded-map-light' : 'folded-map-shade'}
                x={i * panel}
                width={panel}
                height={height}
              />
              <path className="folded-map-crease" d={`M${i * panel} ${height / 2}h${panel}`} />
            </g>
          </g>
        );
      })}
      {panels.slice(1).map((i) => (
        <path
          key={i}
          className="folded-map-crease"
          d={`M${i * panel} ${i % 2 ? RISE : 0}v${height}`}
        />
      ))}
      <path className="folded-map-edge" d={paper()} />
    </svg>
  );
}

/** One map on the paper: the country's, or Alaska's and Hawaii's in their boxes. */
function Part({ part, boxed }: { part: FoldedPart; boxed: boolean }) {
  const id = useId();
  const [x, y, width, height] = part.box;
  const own = part.areas.map((area) => area.d).join('');
  return (
    <g>
      <defs>
        <clipPath id={`${id}-box`}>
          <rect x={x} y={y} width={width} height={height} />
        </clipPath>
        <clipPath id={`${id}-land`}>
          <path d={own} />
        </clipPath>
        <filter id={`${id}-glow`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <g clipPath={`url(#${id}-box)`}>
        <rect className="folded-map-sea" x={x} y={y} width={width} height={height} />
        <path className="folded-map-grid" d={part.grid} />
        <path className="folded-map-sea-glow" d={part.land + own} filter={`url(#${id}-glow)`} />
        <path className="folded-map-land" d={part.land} />
        <path className="folded-map-coast" d={own} />
        {part.areas.map(({ d, tint }, i) => (
          <path key={i} className={`folded-map-area folded-map-area--${AREA_TINTS[tint]}`} d={d} />
        ))}
        <g clipPath={`url(#${id}-land)`}>
          <path className="folded-map-land-glow" d={own} filter={`url(#${id}-glow)`} />
        </g>
      </g>
      {boxed && (
        <>
          <rect className="folded-map-frame" x={x} y={y} width={width} height={height} />
          <rect
            className="folded-map-frame folded-map-frame--thin"
            x={x + 3}
            y={y + 3}
            width={width - 6}
            height={height - 6}
          />
        </>
      )}
    </g>
  );
}

export default FoldedMap;
