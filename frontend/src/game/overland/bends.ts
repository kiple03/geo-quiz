type Point = readonly [x: number, y: number];
/** A straight step of a line, between two stops. */
export type Segment = readonly [from: Point, to: Point];

/** Two segments closer in direction than this may lie on top of each other. */
const NEAR_ANGLE = Math.sin((15 * Math.PI) / 180);
/** How far apart they must be at the middle of the shorter one, as a share of it. */
const APART = 0.13;
/** How far a bent one goes out at its middle, as a share of its length. */
const BEND = 0.16;

const lengthOf = ([[x0, y0], [x1, y1]]: Segment) => Math.hypot(x1 - x0, y1 - y0);
const middleOf = ([[x0, y0], [x1, y1]]: Segment): Point => [(x0 + x1) / 2, (y0 + y1) / 2];

/** Which side of a segment a point is on, and how far from its line: positive to its right. */
function sideOf([[x0, y0], [x1, y1]]: Segment, [x, y]: Point): number {
  const length = Math.hypot(x1 - x0, y1 - y0) || 1;
  return ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / length;
}

/** Whether two segments look like one line: the same way, and one along the other. */
function overlap(a: Segment, b: Segment): boolean {
  const [short, long] = lengthOf(a) < lengthOf(b) ? [a, b] : [b, a];
  const size = lengthOf(short);
  if (size === 0) return false;
  const turn = Math.abs(sideOf(long, short[1]) - sideOf(long, short[0])) / size;
  if (turn > NEAR_ANGLE) return false;
  const [x, y] = middleOf(short);
  if (Math.abs(sideOf(long, [x, y])) > APART * size) return false;
  const [[x0, y0], [x1, y1]] = long;
  const along = ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / lengthOf(long) ** 2;
  return along > 0 && along < 1;
}

/**
 * For each segment, the point to bend it by (the control point of a curve), or undefined for a
 * straight one. One that would lie on top of an earlier one bends away from it; the earlier stays,
 * so nothing drawn moves as the line grows.
 */
export function bendsOf(segments: readonly Segment[]): (Point | undefined)[] {
  return segments.map((segment, i) => {
    const under = segments.slice(0, i).find((earlier) => overlap(earlier, segment));
    if (!under) return undefined;
    const [[x0, y0], [x1, y1]] = segment;
    const [mx, my] = middleOf(segment);
    // The middle of the shorter one tells the side, whichever that is.
    const side =
      lengthOf(under) < lengthOf(segment)
        ? sideOf(segment, middleOf(under))
        : sideOf(segment, under[0]) + sideOf(segment, under[1]);
    // A curve goes half as far out as its control point.
    const out = 2 * BEND * (side > 0 ? 1 : -1);
    return [mx + (y1 - y0) * out, my - (x1 - x0) * out];
  });
}
