import { seededRng } from '../../../game/engine/random';
import { f } from './layout';

type Point = [number, number];

const pathOf = (points: readonly Point[]) =>
  `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}`;

/** A mountain as an old map engraves it, as path data. */
export interface Mountain {
  /** Its whole shape, to fill. */
  area: string;
  /** Its two slopes, to draw. */
  outline: string;
  /** The ridge from the top, where the shade begins. */
  ridge: string;
  /** Strokes down the shaded side, and a few on the light one. */
  strokes: string;
}

const RIDGE_STEPS = 14;
const SLOPE_STEPS = 26;

/** A mountain with its top `height` over (`x`, `base`) and its feet `halfWidth` to each side. */
export function engraveMountain(
  seed: number,
  x: number,
  base: number,
  height: number,
  halfWidth: number,
): Mountain {
  const rng = seededRng(seed);
  const top = base - height;

  const slope = (direction: 1 | -1) =>
    Array.from({ length: SLOPE_STEPS + 1 }, (_, i): Point => {
      const t = i / SLOPE_STEPS;
      const rough = i > 0 && i < SLOPE_STEPS;
      const y = base - height * (1 - t) ** 1.28 + (rough ? (rng() - 0.5) * height * 0.045 : 0);
      const dx = halfWidth * t * direction + (rough ? (rng() - 0.5) * halfWidth * 0.03 : 0);
      return [x + dx, Math.min(base, y)];
    });
  const left = slope(-1);
  const right = slope(1);

  const ridge: Point[] = [[x, top]];
  for (let i = 1; i <= RIDGE_STEPS; i++) {
    const [lastX] = ridge[i - 1];
    ridge.push([lastX + (rng() - 0.42) * halfWidth * 0.085, top + (height * i) / RIDGE_STEPS]);
  }
  const ridgeAt = (y: number) => {
    const at = Math.max(0, Math.min(RIDGE_STEPS - 0.01, ((y - top) / height) * RIDGE_STEPS));
    const i = Math.floor(at);
    return ridge[i][0] + (ridge[i + 1][0] - ridge[i][0]) * (at - i);
  };
  const edgeAt = (side: Point[], y: number) =>
    (side.find(([, sideY], i) => i > 0 && sideY >= y) ?? side[SLOPE_STEPS])[0];

  let strokes = '';
  for (let y = top + 3; y < base; y += height > 60 ? 2.5 : 2) {
    const from = ridgeAt(y);
    const to = edgeAt(right, y);
    // The shaded side: slanting strokes, fewer towards the edge.
    for (let part = 0; part < 1; part += 9 / Math.max(9, to - from)) {
      if (rng() < 0.12 + part * 0.42) continue;
      const startX = from + (to - from) * part + rng() * 3;
      const length = 4 + rng() * 6;
      const endY = Math.min(base, y + length);
      const endX = Math.min(startX + length * 0.62, edgeAt(right, endY) - 0.5);
      if (startX < to - 1) strokes += `M${f(startX)} ${f(y)}L${f(endX)} ${f(endY)}`;
    }
    // A few strokes on the light side.
    if (rng() < 0.55) {
      const edge = edgeAt(left, y);
      const startX = edge + (from - edge) * rng() * 0.8 + 1;
      const length = 3 + rng() * 6;
      if (y + length < base) strokes += `M${f(startX)} ${f(y)}l${f(-length / 2)} ${f(length)}`;
    }
  }

  const outline = pathOf([...left.slice().reverse(), ...right.slice(1)]);
  return { area: `${outline}Z`, outline, ridge: pathOf(ridge), strokes };
}
