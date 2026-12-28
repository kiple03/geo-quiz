type Point = readonly [x: number, y: number];
/** A straight step of a line, between two stops. */
export type Segment = readonly [from: Point, to: Point];

/** Two lines nearer than this, on average along the shorter and as a share of it, look like one. */
const APART = 0.1;
/** How far a line may go out at its middle, as a share of its length: the first that is clear. */
const BENDS = [0, 0.18, 0.32];
/** Where on a line the distance to another is measured. */
const AT = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

const lengthOf = ([[x0, y0], [x1, y1]]: Segment) => Math.hypot(x1 - x0, y1 - y0);

/** The control point of a curve that goes `out` at its middle, to the left if negative. */
function controlOf([[x0, y0], [x1, y1]]: Segment, out: number): Point {
  // A curve goes half as far out as its control point.
  return [(x0 + x1) / 2 + (y1 - y0) * 2 * out, (y0 + y1) / 2 - (x1 - x0) * 2 * out];
}

const pointsOf = ([[x0, y0], [x1, y1]]: Segment, [cx, cy]: Point): Point[] =>
  AT.map((t) => {
    const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
    return [a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1];
  });

/** How far a point is from a line through these points. */
function distance([x, y]: Point, line: readonly Point[]): number {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [[x0, y0], [x1, y1]] = [line[i - 1], line[i]];
    const [dx, dy] = [x1 - x0, y1 - y0];
    const along = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1);
    const t = Math.max(0, Math.min(1, along));
    least = Math.min(least, Math.hypot(x - x0 - t * dx, y - y0 - t * dy));
  }
  return least;
}

interface Drawn {
  length: number;
  points: Point[];
}

/** How far apart two lines are, on average along the shorter one and as a share of it. */
function apart(a: Drawn, b: Drawn): number {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (short.length === 0) return Infinity;
  const sum = short.points.reduce((total, point) => total + distance(point, long.points), 0);
  return sum / short.points.length / short.length;
}

/**
 * For each segment, the point to bend it by (the control point of a curve), or undefined for a
 * straight one. One that would lie on top of an earlier one, straight or bent, bends away; the
 * earlier stays, so nothing drawn moves as the line grows.
 */
export function bendsOf(segments: readonly Segment[]): (Point | undefined)[] {
  const drawn: Drawn[] = [];
  return segments.map((segment) => {
    const length = lengthOf(segment);
    let best: { room: number; line: Drawn; bend: Point | undefined } | undefined;
    for (const size of BENDS) {
      // Of the two sides, the one with more room.
      for (const out of size === 0 ? [0] : [size, -size]) {
        const control = controlOf(segment, out);
        const line = { length, points: pointsOf(segment, control) };
        const room = Math.min(Infinity, ...drawn.map((earlier) => apart(earlier, line)));
        if (!best || room > best.room) best = { room, line, bend: out ? control : undefined };
      }
      if (best!.room > APART) break;
    }
    drawn.push(best!.line);
    return best!.bend;
  });
}
