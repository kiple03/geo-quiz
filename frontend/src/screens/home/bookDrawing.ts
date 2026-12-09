import { geoPath } from 'd3-geo';
import type { Options } from 'roughjs/bin/core';
import type { RoughGenerator } from 'roughjs/bin/generator';
import type { Country, WorldTopology } from '../../data/types';
import type { Region } from '../../game/regions';
import { largeParts, regionOutline, sketchProjection, type Box } from './atlasSketch';

/**
 * The region book's drawings (ADR 0024), made with Rough.js so they look sketched by
 * hand: a region alone on its page, or the whole world across both pages.
 */

/** A region's plate: one page. */
export const PAGE = { width: 400, height: 360 };
/** The whole world: both pages. */
export const SPREAD = { width: 860, height: 400 };

/**
 * One drawn path: a line in ink, hatching in the region's colour, a faint line, or a
 * shape filled with the region's colour.
 */
export interface SketchStroke {
  d: string;
  kind: 'line' | 'hatch' | 'faint' | 'fill';
}

export interface BookSketch {
  width: number;
  height: number;
  /** The land's own outline, for the wash and the rings round the coast. */
  land: string;
  strokes: SketchStroke[];
  /** Sea names, lettered on the world's spread. */
  seas: { name: string; x: number; y: number }[];
  /** Where "N" goes over the compass (the world's spread only). */
  north: { x: number; y: number } | null;
}

// Rough.js writes colours as attributes; these stand-ins tell the strokes apart, and
// the component paints them with CSS (so they follow day and night).
const INK = 'ink';
const TINT = 'tint';
const FAINT = 'faint';

function strokes(generator: RoughGenerator, drawable: ReturnType<RoughGenerator['path']>) {
  return generator.toPaths(drawable).map((p): SketchStroke => ({
    d: p.d,
    kind:
      p.fill === TINT
        ? 'fill'
        : p.stroke === TINT
          ? 'hatch'
          : p.stroke === FAINT
            ? 'faint'
            : 'line',
  }));
}

const SEAS: [string, number, number][] = [
  ['Pacific', -150, 2],
  ['Atlantic', -42, 20],
  ['Indian', 80, -28],
];

/** A region's sketch for its page, or (for null) the world's for both pages. */
export function drawBookSketch(
  generator: RoughGenerator,
  world: WorldTopology,
  countries: readonly Country[],
  region: Region | null,
  seed: number,
): BookSketch {
  const { width, height } = region ? PAGE : SPREAD;
  const box: Box = region
    ? [
        [30, 30],
        [width - 30, height - 30],
      ]
    : [
        [24, 16],
        [width - 24, height - 16],
      ];
  const outline = regionOutline(world, countries, region);
  const projection = sketchProjection(outline, region, box);
  const path = geoPath(projection);
  const land = path(largeParts(outline, path, region ? 6 : 4)) ?? '';
  const base: Options = { seed, roughness: 0.5, stroke: FAINT, strokeWidth: 0.8 };
  const drawn: SketchStroke[] = land
    ? strokes(
        generator,
        generator.path(land, {
          seed,
          roughness: 1.1,
          bowing: 1,
          stroke: INK,
          strokeWidth: 1.5,
          fill: TINT,
          fillStyle: 'hachure',
          hachureAngle: -41,
          hachureGap: 6,
          fillWeight: 0.75,
        }),
      )
    : [];
  if (region) return { width, height, land, strokes: drawn, seas: [], north: null };

  // The world's spread: sea names over a few strokes of waves, and a compass.
  const seas = SEAS.map(([name, lon, lat]) => {
    const [x, y] = projection([lon, lat]) ?? [0, 0];
    for (const dy of [10, 16]) {
      const wave: [number, number][] = [-20, -10, 0, 10, 20].map((dx, i) => [
        x + dx,
        y + dy - (i % 2) * 3,
      ]);
      drawn.push(...strokes(generator, generator.curve(wave, { ...base, seed: seed + dy })));
    }
    return { name, x, y };
  });
  const [cx, cy, r] = [width - 52, height - 56, 23];
  drawn.push(
    ...strokes(generator, generator.circle(cx, cy, r * 2, { ...base, stroke: INK })),
    ...strokes(
      generator,
      generator.polygon(
        [
          [cx, cy - r * 0.65],
          [cx + 5, cy],
          [cx, cy + r * 0.65],
          [cx - 5, cy],
        ],
        { ...base, stroke: INK, fill: TINT, fillStyle: 'solid' },
      ),
    ),
  );
  return { width, height, land, strokes: drawn, seas, north: { x: cx, y: cy - r * 0.75 } };
}

/** A marker's swipe under the title, in a 300 × 60 box (stretched to the name). */
export function drawSwipe(generator: RoughGenerator, seed: number): SketchStroke[] {
  return strokes(
    generator,
    generator.polygon(
      [
        [4, 12],
        [294, 4],
        [298, 50],
        [10, 56],
      ],
      {
        seed,
        roughness: 1.6,
        bowing: 2,
        stroke: 'none',
        fill: TINT,
        fillStyle: 'zigzag',
        hachureAngle: -8,
        hachureGap: 3.2,
        fillWeight: 3.4,
      },
    ),
  );
}
