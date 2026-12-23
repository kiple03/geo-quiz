import type { Country } from '../../../data/types';
import type { FoundState } from '../../../data/progress';
import { OCEAN_NAMES } from '../../../game/globe/oceanNames';
import {
  clamp,
  onSphere,
  placeAt,
  project,
  smooth,
  type GlobeProjection,
  type Vector,
} from '../globeView';
import { globeCountries } from '../states';
import { shapeAt, type GlobeLand, type LandPart, type LandShape } from './globeLand';
import { cssOf, type GlobeColors } from './landLook';
import { stateIn, type LandLook } from './paintLand';

/** What is drawn over the globe on a canvas of its own: dots, names, outlines, the rim. */

/** A country on the globe's list, with its land. */
export interface GlobePlace {
  id: string;
  name: string;
  shape: LandShape;
  /** Its land's middle, and its capital. */
  at: Vector;
  capital?: { name: string; at: Vector };
}

/** The countries on the globe, without territories, the largest first. */
export function globePlaces({ shapes }: GlobeLand, countries: readonly Country[]): GlobePlace[] {
  return globeCountries(countries)
    .flatMap(({ id, name, capitals, capitalPositions }) => {
      const shape = shapes.get(id);
      if (!shape) return [];
      const capital =
        capitals[0] && capitalPositions[0]
          ? { name: capitals[0], at: onSphere(capitalPositions[0]) }
          : undefined;
      return [{ id, name, shape, at: onSphere(shape.main.at), capital }];
    })
    .sort((a, b) => b.shape.main.area - a.shape.main.area);
}

/** A dot goes as its country gets this wide, px: then it can be seen and tapped by itself. */
const DOT_GOES = [10, 18] as const;
/** How far from a dot a tap or click at sea still means it, px. */
const DOT_REACH = { touch: 20, mouse: 9 } as const;
/** On a larger country's land only the dot itself, and for a finger a part of that country. */
const DOT_ITSELF = 6;
const SHARED_LAND = 1 / 5;

/** How clearly a small country's dot shows. Smoothly: on a globe that turns, a dot that pops up is what the eye goes to. */
export const dotOpacity = (breadth: number, depth: number, pxPerRadian: number) =>
  smooth(0.03, 0.2, depth) * (1 - smooth(...DOT_GOES, breadth * pxPerRadian));

/** The small country whose dot is meant at `[x, y]` px. */
export function dotAt(
  places: readonly GlobePlace[],
  [x, y]: readonly [number, number],
  projection: GlobeProjection,
  reach: number,
): GlobePlace | undefined {
  let nearest: GlobePlace | undefined;
  let least = reach;
  for (const place of places) {
    if (!place.shape.small) continue;
    const on = project(place.at, projection);
    if (dotOpacity(place.shape.breadth, on.depth, projection.pxPerRadian) < 0.3) continue;
    const away = Math.hypot(on.x - x, on.y - y);
    if (away <= least) [nearest, least] = [place, away];
  }
  return nearest;
}

/** The country meant at `[x, y]` px. A larger one keeps its own land, but for the dots on it. */
export function pickPlace(
  places: readonly GlobePlace[],
  land: GlobeLand,
  at: readonly [number, number],
  projection: GlobeProjection,
  touch: boolean,
): GlobePlace | undefined {
  const on = placeAt(at, projection);
  const id = on && shapeAt(land, on);
  const under = id ? places.find((place) => place.id === id) : undefined;
  let reach: number = touch ? DOT_REACH.touch : DOT_REACH.mouse;
  if (under && !under.shape.small) {
    const room = touch ? under.shape.breadth * projection.pxPerRadian * SHARED_LAND : 0;
    reach = clamp(room, DOT_ITSELF, reach);
  }
  return dotAt(places, at, projection, reach) ?? under;
}

export interface Marks {
  places: readonly GlobePlace[];
  projection: GlobeProjection;
  colors: GlobeColors;
  look: LandLook;
  /** Discovered countries show their capitals. */
  capitals: boolean;
  dotFlags: ReadonlyMap<string, CanvasImageSource>;
  /** Country ids. */
  picked: string | null;
  hovered: string | null;
  /** Where the mouse is, px, for the name of the country it is on. */
  pointer: readonly [number, number];
  /** The page's fonts. */
  fonts: { text: string; letter: string };
}

type Pen = CanvasRenderingContext2D;
const TURN = 2 * Math.PI;

export function drawMarks(c: Pen, marks: Marks) {
  const { projection, colors, places, picked, hovered } = marks;
  const { width, height, radius } = projection;
  const ink = cssOf(colors.ink);
  c.clearRect(0, 0, width, height);
  c.save();
  drawRim(c, projection, ink);
  c.beginPath();
  c.arc(width / 2, height / 2, radius, 0, TURN);
  c.clip();
  drawSeaNames(c, marks);
  const find = (id: string | null) => (id ? places.find((place) => place.id === id) : undefined);
  const under = find(hovered);
  const chosen = find(picked);
  if (under) outline(c, under.shape, projection, { ink, width: 2, light: true });
  if (chosen) outline(c, chosen.shape, projection, { ink, width: 2.8, light: false });
  for (const place of places) if (place.shape.small) drawDot(c, place, marks);
  if (marks.capitals) drawCapitals(c, marks);
  c.restore();
  if (under && under !== chosen) drawLabel(c, under.name, marks);
}

/** The globe's edge, with a mark every 5° round it, longer every 30°. */
function drawRim(c: Pen, { width, height, radius }: GlobeProjection, ink: string) {
  const [x, y] = [width / 2, height / 2];
  c.strokeStyle = ink;
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(x, y, radius, 0, TURN);
  c.stroke();
  c.lineWidth = 1;
  c.globalAlpha = 0.65;
  c.beginPath();
  for (let i = 0; i < 72; i++) {
    const [cos, sin] = [Math.cos((i * TURN) / 72), Math.sin((i * TURN) / 72)];
    const end = radius + (i % 6 ? 6 : 10);
    c.moveTo(x + cos * (radius + 3), y + sin * (radius + 3));
    c.lineTo(x + cos * end, y + sin * end);
  }
  c.stroke();
  c.globalAlpha = 1;
}

const vectors = new WeakMap<LandPart, Vector[]>();
/** More points than this in an outline make no difference on screen. */
const MOST_POINTS = 900;
/** Islands smaller than this (square degrees) get no outline. */
const LEAST_AREA = 0.02;

function outlineOf(part: LandPart): Vector[] {
  if (!vectors.has(part)) {
    const [ring] = part.rings;
    const step = Math.max(1, Math.ceil(ring.length / MOST_POINTS));
    vectors.set(part, ring.filter((_, i) => i % step === 0).map(onSphere));
  }
  return vectors.get(part)!;
}

function outline(
  c: Pen,
  { parts, main }: LandShape,
  projection: GlobeProjection,
  { ink, width, light }: { ink: string; width: number; light: boolean },
) {
  c.beginPath();
  for (const part of parts) {
    if (part.area < LEAST_AREA && part !== main) continue;
    const line = outlineOf(part);
    let drawing = false;
    for (const at of [...line, line[0]]) {
      const { x, y, depth } = project(at, projection);
      if (depth < 0) drawing = false;
      else if (drawing) c.lineTo(x, y);
      else {
        c.moveTo(x, y);
        drawing = true;
      }
    }
  }
  if (light) {
    c.fillStyle = 'rgb(255 250 235 / 0.18)';
    c.fill();
  }
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.lineJoin = 'round';
  c.stroke();
}

function drawDot(c: Pen, { id, shape, at }: GlobePlace, marks: Marks) {
  const { projection, colors, look, dotFlags, picked } = marks;
  const { x, y, depth } = project(at, projection);
  const opacity = dotOpacity(shape.breadth, depth, projection.pxPerRadian);
  if (opacity === 0) return;
  const state: FoundState = stateIn(look, id);
  const flag = look.flags && state === 'discovered' ? dotFlags.get(id) : undefined;
  const radius = flag
    ? clamp(4.6 * projection.zoom ** 0.6, 4.6, 11)
    : clamp(3.6 * projection.zoom ** 0.4, 3.6, 6);
  const circle = () => {
    c.beginPath();
    c.arc(x, y, radius, 0, TURN);
  };
  c.save();
  c.globalAlpha = opacity;
  circle();
  c.fillStyle = state === 'discovered' ? look.tints[id] : look.ground;
  c.fill();
  if (flag || state === 'spotted') {
    c.save();
    c.clip();
    if (flag) c.drawImage(flag, x - radius * 1.45, y - radius * 1.08, radius * 2.9, radius * 2.16);
    else {
      c.strokeStyle = look.pencil;
      c.globalAlpha = opacity * 0.8;
      c.lineWidth = 0.9;
      c.beginPath();
      for (let up = -2 * radius; up < 2 * radius; up += 2.6) {
        c.moveTo(x - radius, y + up + radius * 0.8);
        c.lineTo(x + radius, y + up - radius * 0.8);
      }
      c.stroke();
    }
    c.restore();
  }
  c.strokeStyle = cssOf(colors.ink);
  c.lineWidth = id === picked ? 2.6 : 1;
  circle();
  c.stroke();
  c.restore();
}

/** The seas have names from this radius on (px in the middle): smaller ones can't be read. */
const NAMES_FROM = 130;

function drawSeaNames(c: Pen, { projection, colors, fonts }: Marks) {
  const { pxPerRadian, zoom } = projection;
  if (pxPerRadian < NAMES_FROM) return;
  c.save();
  c.fillStyle = cssOf(colors.letter);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const { text, at, size } of OCEAN_NAMES) {
    const opacity = smooth(0.42, 0.68, project(onSphere(at), projection).depth);
    if (opacity === 0) continue;
    // Closer up the letters grow, but less than the sea they are on.
    const px = Math.max(8, (pxPerRadian / zoom ** 0.5) * 0.058 * size);
    c.font = `italic 400 ${px}px ${fonts.letter}`;
    c.globalAlpha = opacity * 0.95;
    const [lon, lat] = at;
    const step = ((px * 1.02) / pxPerRadian / Math.cos((lat * Math.PI) / 180)) * (180 / Math.PI);
    // Letter by letter along the parallel.
    [...text].forEach((letter, i) => {
      const on = lon + (i - (text.length - 1) / 2) * step;
      const a = project(onSphere([on - 0.4, lat]), projection);
      const b = project(onSphere([on + 0.4, lat]), projection);
      if (a.depth < 0.05 || b.depth < 0.05) return;
      c.save();
      c.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
      c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      c.fillText(letter, 0, 0);
      c.restore();
    });
  }
  c.restore();
}

type Box = readonly [left: number, top: number, right: number, bottom: number];
const overlap = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** From this zoom on every capital is named, where there is room. */
const ALL_NAMES_FROM = 6;

/** The discovered countries' capitals: a dot each, and the name where there is room for it. */
function drawCapitals(c: Pen, { places, projection, colors, look, picked, fonts }: Marks) {
  const { zoom, width, height, pxPerRadian } = projection;
  const [ink, halo] = [cssOf(colors.ink), cssOf(colors.halo)];
  const grown = clamp(zoom ** 0.45, 1, 2.1);
  const taken: Box[] = [];
  const shown = places
    .flatMap(({ id, capital, shape }) =>
      capital && stateIn(look, id) === 'discovered'
        ? [
            {
              id,
              name: capital.name,
              wide: shape.breadth * pxPerRadian,
              ...project(capital.at, projection),
            },
          ]
        : [],
    )
    .filter(
      ({ x, y, depth }) => depth > 0.06 && x > -20 && x < width + 20 && y > -20 && y < height + 20,
    )
    // The picked one first, then the largest countries: they get the room.
    .sort((a, b) => Number(b.id === picked) - Number(a.id === picked));
  c.save();
  for (const { x, y, depth, wide } of shown) {
    const radius = 2.5 * grown * clamp(wide / 26, 0.6, 1);
    c.globalAlpha = smooth(0.06, 0.25, depth);
    for (const [r, color] of [
      [radius + 1.5, halo],
      [radius, ink],
    ] as const) {
      c.beginPath();
      c.arc(x, y, r, 0, TURN);
      c.fillStyle = color;
      c.fill();
    }
    taken.push([x - radius - 1, y - radius - 1, x + radius + 1, y + radius + 1]);
  }
  const px = clamp(10.5 * zoom ** 0.22, 10.5, 15);
  c.font = `600 ${px}px ${fonts.text}`;
  c.textAlign = 'left';
  c.textBaseline = 'top';
  c.lineWidth = 3.4;
  c.lineJoin = 'round';
  c.strokeStyle = halo;
  c.fillStyle = ink;
  const gap = 5 + 2 * grown;
  for (const { id, name, x, y, depth, wide } of shown) {
    const long = c.measureText(name).width;
    const fits = long <= wide * 1.05 || id === picked || zoom >= ALL_NAMES_FROM;
    if (depth < 0.3 || !fits) continue;
    const boxes = [
      [gap, -px / 2],
      [-long - gap, -px / 2],
      [-long / 2, 6],
      [-long / 2, -px - 7],
    ].map(([dx, dy]): Box => [x + dx, y + dy, x + dx + long, y + dy + px]);
    const free = boxes.find((box) => !taken.some((other) => overlap(box, other)));
    if (!free) continue;
    taken.push([free[0] - 2, free[1] - 1, free[2] + 2, free[3] + 1]);
    c.globalAlpha = smooth(0.3, 0.45, depth);
    c.strokeText(name, free[0], free[1]);
    c.fillText(name, free[0], free[1]);
  }
  c.restore();
}

/** The name of the country under the mouse. */
function drawLabel(c: Pen, text: string, { pointer, projection, colors, fonts }: Marks) {
  c.save();
  c.font = `650 14px ${fonts.text}`;
  const long = c.measureText(text).width + 18;
  const x = clamp(pointer[0], long / 2 + 4, projection.width - long / 2 - 4);
  const y = Math.max(16, pointer[1] - 20);
  c.fillStyle = cssOf(colors.ink);
  c.fillRect(x - long / 2, y - 13, long, 26);
  c.fillStyle = cssOf(colors.halo);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y + 0.5);
  c.restore();
}
