import type { RoughGenerator } from 'roughjs/bin/generator';

/** One drawn path of a swatch: its ink outline, hatching, or a solid fill. */
export interface SwatchStroke {
  d: string;
  kind: 'line' | 'hatch' | 'fill';
}

// Rough.js writes colours as attributes; these stand-ins tell the strokes apart, and
// CSS paints them (so they follow day and night, and each row's tint).
const INK = 'ink';
const TINT = 'tint';

/** The swatch's box in its 44 × 32 viewBox. */
export const SWATCH_BOX = { width: 44, height: 32 };

/**
 * A map key's swatch for the region book (ADR 0028), drawn by hand: hatched in the
 * region's colour, or filled solid when chosen. The same seed draws the same box.
 */
export function drawSwatch(
  generator: RoughGenerator,
  seed: number,
  filled: boolean,
): SwatchStroke[] {
  const drawable = generator.rectangle(3, 3, 38, 26, {
    seed,
    roughness: 1.4,
    stroke: INK,
    fill: TINT,
    fillStyle: filled ? 'solid' : 'hachure',
    hachureGap: 4,
    fillWeight: 1.3,
  });
  return generator.toPaths(drawable).map(({ d, fill, stroke }) => ({
    d,
    kind: fill === TINT ? 'fill' : stroke === TINT ? 'hatch' : 'line',
  }));
}
