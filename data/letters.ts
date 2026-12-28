/**
 * The drawings of the A to Z game (ADR 0077), in `frontend/public/data/a-to-z/`: the land on each
 * letter's small globe, and the two hemispheres behind the collection.
 */
import { geoAzimuthalEqualArea, geoGraticule, geoPath } from 'd3-geo';
import type { Position } from 'geojson';
import { merge } from 'topojson-client';
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification';
import {
  LETTER_SIZE,
  lettersOf,
  parseLetterArt,
  TILE_LETTERS,
  type Letter,
} from '../frontend/src/data/letters.ts';
import { OUTLINE_SIZE, parseOutlines, type Outlines } from '../frontend/src/data/outlines.ts';
import type { Country } from '../frontend/src/data/types.ts';
import { areaOf, pathOf, simplified } from './outlines.ts';

/** How far a line may move, in the drawings' units: they are at most 200 px wide. */
const TOLERANCE = 5;
/** Islets under this don't show, in units². */
const LEAST_ISLET = 60;
/** What the globe's edge leaves round it. */
const MARGIN = 40;

/** The closed rings of `pathOf`'s path data: whole numbers, `M`, `l`, `h`, `v` and `z`. */
function ringsOf(d: string): Position[][] {
  return d
    .split('z')
    .filter(Boolean)
    .map((part) => {
      let [x, y] = [0, 0];
      const ring: Position[] = [];
      for (const [, command, numbers] of part.matchAll(/([Mlhv])([^Mlhv]*)/g)) {
        const values = (numbers.match(/-?\d+/g) ?? []).map(Number);
        if (command === 'M') [x, y] = values;
        if (command === 'h') x += values[0];
        if (command === 'v') y += values[0];
        if (command === 'M' || command === 'h' || command === 'v') ring.push([x, y]);
        if (command !== 'l') continue;
        for (let i = 0; i < values.length; i += 2) {
          x += values[i];
          y += values[i + 1];
          ring.push([x, y]);
        }
      }
      return [...ring, ring[0]];
    });
}

/**
 * A letter's countries as the land of a small globe: an ornament, not a key, as a letter played
 * again mustn't tell its countries. So each is turned, and overlaps its neighbours.
 */
function landOf({ countries, index }: Letter, outlines: Outlines): string {
  const count = countries.length;
  const columns = count === 2 ? 1 : Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const room = LETTER_SIZE - 2 * MARGIN;
  return countries
    .map(({ id }, k) => {
      const outline = outlines.get(id);
      if (!outline) return ''; // Nauru has no good shape.
      const row = Math.floor(k / columns);
      const inRow = row === rows - 1 ? count - row * columns : columns;
      const [width, height] = [room / inRow, room / rows];
      const [x, y] = [MARGIN + ((k % columns) + 0.5) * width, MARGIN + (row + 0.5) * height];
      const scale = (Math.min(width, height) * (count < 3 ? 1.15 : 1.4)) / OUTLINE_SIZE;
      const angle = ((70 + ((k * 137 + index * 53) % 220)) * Math.PI) / 180;
      const [sin, cos] = [Math.sin(angle) * scale, Math.cos(angle) * scale];
      const rings = ringsOf(outline.d).map((ring) =>
        ring.map(([px, py]) => {
          const [dx, dy] = [px - outline.width / 2, py - outline.height / 2];
          return [x + dx * cos - dy * sin, y + dx * sin + dy * cos];
        }),
      );
      const largest = Math.max(...rings.map(areaOf));
      return rings
        .filter((ring) => areaOf(ring) >= Math.min(LEAST_ISLET, largest))
        .map((ring) => pathOf(simplified(ring, TOLERANCE)))
        .join('');
    })
    .join('');
}

const RADIUS = 300;
/** The middle of each hemisphere: the Americas, and the old world. */
const HEMISPHERES = { west: -110, east: 70 };

/** A hemisphere of an old world map, as a picture whose ink the page chooses (a CSS mask). */
function hemisphere(world: Topology, longitude: number): string {
  const { geometries } = world.objects.world as GeometryCollection;
  const land = merge(
    world,
    geometries.filter(
      (g): g is Polygon | MultiPolygon => g.type === 'Polygon' || g.type === 'MultiPolygon',
    ),
  );
  const path = geoPath(
    geoAzimuthalEqualArea()
      .rotate([-longitude, 0])
      .clipAngle(90)
      .translate([0, 0])
      .scale(RADIUS / Math.SQRT2)
      .precision(0.4),
  ).digits(1);
  const rings = (path(land) ?? '')
    .split('M')
    .filter(Boolean)
    .map((ring) =>
      ring
        .replace('Z', '')
        .split('L')
        .map((p) => p.split(',').map(Number)),
    )
    .map((ring) => simplified([...ring, ring[0]], 0.5))
    .filter((ring) => ring.length > 3 && areaOf(ring) > 1.5)
    .map(
      (ring) =>
        `M${ring
          .slice(0, -1)
          .map((p) => p.join(' '))
          .join('L')}Z`,
    )
    .join('');
  const grid = path(geoGraticule().step([15, 15])());
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-316 -316 632 632" stroke="#000">\n` +
    `<path d="${rings}" fill-opacity=".13"/>\n` +
    `<path d="${grid}" fill="none" stroke-width=".6" opacity=".6"/>\n` +
    `<g fill="none"><circle r="300"/><circle r="306" stroke-width="2.4"/><circle r="312"/></g>\n` +
    `</svg>\n`
  );
}

/** The files, by name, from the other files of the dataset. */
export function buildLetters(
  countries: readonly Country[],
  shapesJson: string,
  topoJson: string,
): Map<string, string> {
  const outlines = parseOutlines(JSON.parse(shapesJson));
  const letters = lettersOf(countries);
  const file = (wanted: readonly Letter[]) => {
    const lines = wanted.map((l) => `"${l.letter}":${JSON.stringify(landOf(l, outlines))}`);
    const content = `{\n${lines.join(',\n')}\n}\n`;
    parseLetterArt(JSON.parse(content)); // the check the frontend makes too
    return content;
  };
  const world = JSON.parse(topoJson) as Topology;
  return new Map([
    ['letters.json', file(letters)],
    [
      'tile.json',
      file(letters.filter((l) => (TILE_LETTERS as readonly string[]).includes(l.letter))),
    ],
    ...Object.entries(HEMISPHERES).map(
      ([name, longitude]) => [`${name}.svg`, hemisphere(world, longitude)] as const,
    ),
  ]);
}
