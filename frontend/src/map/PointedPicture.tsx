import { type MapBounds, type MapShape } from './geometry';

/** Space around the country, as a share of its longer side. */
const PADDING = 0.35;

interface PointedPictureProps {
  shapes: readonly MapShape[];
  /** The country under the pointer. */
  shape: MapShape;
  /** What the map shows now, in map units: framed in the picture. */
  view: MapBounds;
  /** The width of a map that goes round, else Infinity. */
  around: number;
}

/**
 * The whole of the country under the pointer, in a corner of the map, for when it runs off
 * the screen: then its highlight alone doesn't show which part of, say, Borneo it is
 * (ADR 0037). Never its name, which would be the answer. Decoration: the keyboard cursor
 * has its own outline.
 */
function PointedPicture({ shapes, shape, view, around }: PointedPictureProps) {
  const [[x0, y0], [x1, y1]] = shape.labelBounds;
  const pad = Math.max(x1 - x0, y1 - y0) * PADDING;
  const [left, top, right, bottom] = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
  // Also what lies across the map's cut, from the next copy of the map (ADR 0043).
  const copies = around === Infinity ? [0] : [-around, 0, around];
  const near = copies.flatMap((shift) =>
    shapes
      .filter(
        ({ bounds: [[a, b], [c, d]] }) =>
          a + shift < right && c + shift > left && b < bottom && d > top,
      )
      .map((s) => ({ ...s, shift })),
  );
  return (
    <svg
      className="world-map__picture"
      viewBox={`${left} ${top} ${right - left} ${bottom - top}`}
      aria-hidden="true"
    >
      {near.map(({ id, d, coast, shift }) => (
        <g key={`${id} ${shift}`} transform={shift ? `translate(${shift})` : undefined}>
          <path
            d={d}
            className={`world-map__picture-land${coast ? ' map-detail-piece' : ''}`}
            data-pointed={id === shape.id || undefined}
          />
          {coast && <path d={coast} className="world-map__picture-land map-detail-coast" />}
        </g>
      ))}
      <rect
        className="world-map__picture-view"
        x={view[0][0]}
        y={view[0][1]}
        width={view[1][0] - view[0][0]}
        height={view[1][1] - view[0][1]}
      />
    </svg>
  );
}

export default PointedPicture;
