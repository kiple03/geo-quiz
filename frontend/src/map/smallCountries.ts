/**
 * Small countries on a map (ADR 0037): which ones get a dot, how the dots share the room,
 * and which country a click or tap means. No drawing and no DOM here: a flat map passes
 * its zoom, and a globe can pass its own points and scale.
 */
import type { MapShape } from './geometry';
import { shortWay } from './wrap';

type Point = [number, number];

/** What the rules need to know of a shape. Lengths are in map units. */
export type SmallShape = Pick<MapShape, 'id' | 'd' | 'labelPoint' | 'breadth' | 'mainKm2'>;

/**
 * A country is small when its largest piece of land is under this: microstates, island
 * nations up to Jamaica, and a few thin or tiny neighbours (Gambia, Brunei, Kosovo).
 */
export const SMALL_MAX_KM2 = 12_500;

/** `limit`: a map's own (`MapGeometry.smallKm2`). */
export const isSmallCountry = (shape: Pick<MapShape, 'mainKm2'>, limit = SMALL_MAX_KM2) =>
  shape.mainKm2 < limit;

/** Sizes on screen, in px. */
export const DOT_RADIUS = 5;
const DOT_MIN_RADIUS = 2.5;
/** The room a crowd's mark takes: three dots together. */
const CROWD_RADIUS = 9;
/** Kept free between two dots. */
const DOT_GAP = 1.5;
/** A dot goes once its country looks this wide: it can be seen and clicked by itself. */
const DOT_HIDE_BREADTH = 10;
/** The same at the deepest zoom, where dots can't be zoomed apart (Saint Martin). */
const DOT_HIDE_BREADTH_DEEPEST = 4;

/** How far from a small country a click still means it: half a 40 px tap target. */
const REACH_TOUCH = 20;
const REACH_MOUSE = 8;
/** Comfortable for a finger: countries this wide, or dots this far apart, need no help. */
const FINGER = 44;
/** A finger covers both of two small countries closer than this. */
const TOO_CLOSE = 22;
/** A neighbour narrower than this is mostly under the dot, so a mouse can't choose either. */
const MOUSE_ROOM = 12;
/** Land of a small country this wide is clicked like any other land (see TOO_CLOSE). */
const DIRECT_BREADTH = 6;

export interface MapScale {
  /** Screen px per map unit at the current zoom. */
  pxPerUnit: number;
  /** Whether the map can't zoom in any further: then nothing may ask for more zoom. */
  deepest: boolean;
  /**
   * The width of a map that goes round, in map units: places on both sides of its cut are
   * neighbours (ADR 0043). Left out for one that doesn't.
   */
  around?: number;
}

/** A dot for one small country, or one mark for a crowd too tight to draw apart. */
export interface Dot {
  shapes: SmallShape[];
  x: number;
  y: number;
  /** Radius on screen, px. */
  radius: number;
}

/** The way from one `x` to another: the short way round, on a map that goes round. */
const sideways = (dx: number, around: number | undefined) => shortWay(dx, around ?? Infinity);

const distance = (
  a: { x: number; y: number },
  b: { x: number; y: number },
  around: number | undefined,
) => Math.hypot(sideways(a.x - b.x, around), a.y - b.y);

/** Where each shape is, on the copy of the map nearest the first one. */
const placesOf = (shapes: readonly SmallShape[], around: number | undefined): Point[] => {
  const [first] = shapes[0].labelPoint;
  return shapes.map(({ labelPoint: [x, y] }) => [first + sideways(x - first, around), y]);
};

function dotFor(shapes: SmallShape[], around: number | undefined): Dot {
  return {
    shapes,
    x: placesOf(shapes, around).reduce((sum, [x]) => sum + x, 0) / shapes.length,
    y: shapes.reduce((sum, s) => sum + s.labelPoint[1], 0) / shapes.length,
    radius: shapes.length > 1 ? CROWD_RADIUS : DOT_RADIUS,
  };
}

/**
 * The dots at this zoom, for small countries that don't look big enough by themselves.
 * Dots near each other shrink so they never overlap; closer still, they become a crowd.
 */
export function layoutDots(
  small: readonly SmallShape[],
  { pxPerUnit, deepest, around }: MapScale,
): Dot[] {
  const hideAt = deepest ? DOT_HIDE_BREADTH_DEEPEST : DOT_HIDE_BREADTH;
  let dots = small.filter((s) => s.breadth * pxPerUnit < hideAt).map((s) => dotFor([s], around));
  const least = (dot: Dot) => (dot.shapes.length > 1 ? CROWD_RADIUS : DOT_MIN_RADIUS);

  // A crowd's mark is larger than a dot, so it may reach further ones: until none is added.
  // At the deepest zoom every country keeps its own dot, or it could never be picked.
  for (let before = Infinity; !deepest && dots.length < before;) {
    before = dots.length;
    const merged: Dot[] = [];
    for (const dot of dots) {
      const i = merged.findIndex(
        (other) => distance(dot, other, around) * pxPerUnit < least(dot) + least(other) + DOT_GAP,
      );
      if (i < 0) merged.push(dot);
      else merged[i] = dotFor([...merged[i].shapes, ...dot.shapes], around);
    }
    dots = merged;
  }

  return dots.map((dot) => {
    if (dot.shapes.length > 1) return dot;
    let { radius } = dot;
    for (const other of dots) {
      if (other === dot) continue;
      const apart = distance(dot, other, around) * pxPerUnit - DOT_GAP;
      radius = Math.min(radius, other.shapes.length > 1 ? apart - CROWD_RADIUS : apart / 2);
    }
    return { ...dot, radius: Math.max(DOT_MIN_RADIUS, radius) };
  });
}

/** What a click means: a country, or a closer look because it could be several. */
export type CountryPick =
  | { kind: 'country'; id: string }
  | {
      kind: 'zoom';
      /** What to bring into view, in map units. */
      bounds: [Point, Point];
      /** The px per map unit at which the countries can be told apart. */
      pxPerUnit: number;
    };

interface PickOptions extends MapScale {
  /** Where the click landed, in map units. */
  point: Point;
  /** The clickable country drawn at that point; undefined for sea and neutral land. */
  land?: SmallShape;
  small: readonly SmallShape[];
  /** The dots drawn now (`layoutDots`). */
  dots: readonly Dot[];
  /** A finger, which covers more than a mouse pointer. */
  touch: boolean;
}

/**
 * The country a click or tap means (ADR 0037); null for none.
 *
 * In open sea the nearest small country within reach gets it. On a neighbour's land the
 * neighbour keeps most of its width. Where a click could mean several countries, the
 * answer is to zoom in, never a guess. That doesn't depend on the country asked, so it
 * gives nothing away.
 */
export function pickCountry({
  point,
  land,
  small,
  dots,
  touch,
  pxPerUnit,
  deepest,
  around,
}: PickOptions): CountryPick | null {
  const onSmall = land !== undefined && small.includes(land);
  if (onSmall && (deepest || land.breadth * pxPerUnit >= DIRECT_BREADTH)) {
    // A finger may have meant a small neighbour it covers too (Bahrain, beside Qatar).
    if (touch && !deepest && land.breadth * pxPerUnit < FINGER) {
      const rivals = small.filter(
        (s) => s.id !== land.id && between(s, land, around) * pxPerUnit < TOO_CLOSE,
      );
      if (rivals.length > 0) return closerLook([land, ...rivals], around);
    }
    return { kind: 'country', id: land.id };
  }

  const neighbour = onSmall ? undefined : land;
  const room = neighbour ? neighbour.breadth * pxPerUnit : Infinity;
  /** On a neighbour too narrow to share. */
  const tight = neighbour !== undefined && !deepest && room < (touch ? FINGER : MOUSE_ROOM);
  const reach = (radius: number) => {
    if (!neighbour) return Math.max(touch ? REACH_TOUCH : REACH_MOUSE, radius);
    if (tight) return touch ? radius + 4 : radius;
    return touch ? Math.max(radius, Math.min(REACH_TOUCH, room / 5)) : radius;
  };

  const [x, y] = point;
  const found: { shapes: SmallShape[]; away: number }[] = [];
  const dotted = new Set<string>();
  for (const dot of dots) {
    for (const s of dot.shapes) dotted.add(s.id);
    const away = distance(dot, { x, y }, around) * pxPerUnit;
    if (away <= reach(dot.radius)) found.push({ shapes: dot.shapes, away });
  }
  // Too big for a dot, but still thin or small for a finger: near its coast or border.
  for (const s of small) {
    if (dotted.has(s.id) || s.breadth * pxPerUnit >= FINGER) continue;
    const limit = reach(0);
    const away = distanceToEdge(s, point, around) * pxPerUnit;
    if (away <= limit) found.push({ shapes: [s], away });
  }
  if (found.length === 0) return land ? { kind: 'country', id: land.id } : null;

  found.sort((a, b) => a.away - b.away);
  const [nearest, ...others] = found;
  if (neighbour && tight) {
    return {
      kind: 'zoom',
      bounds: [point, point],
      pxPerUnit: Math.max(2.5 * pxPerUnit, (1.4 * FINGER) / neighbour.breadth),
    };
  }
  if (nearest.shapes.length > 1) return closerLook(nearest.shapes, around);
  const [first] = nearest.shapes;
  if (touch && !deepest) {
    const rivals = others
      .flatMap((o) => o.shapes)
      .filter((s) => between(s, first, around) * pxPerUnit < TOO_CLOSE);
    if (rivals.length > 0) return closerLook([first, ...rivals], around);
  }
  return { kind: 'country', id: first.id };
}

const between = (a: SmallShape, b: SmallShape, around: number | undefined) =>
  Math.hypot(
    sideways(a.labelPoint[0] - b.labelPoint[0], around),
    a.labelPoint[1] - b.labelPoint[1],
  );

/** The view in which each of these countries has room for a finger. */
function closerLook(shapes: readonly SmallShape[], around: number | undefined): CountryPick {
  const places = placesOf(shapes, around);
  const xs = places.map(([x]) => x);
  const ys = places.map(([, y]) => y);
  let closest = Infinity;
  shapes.forEach((a, i) => {
    for (const b of shapes.slice(i + 1)) closest = Math.min(closest, between(a, b, around));
  });
  return {
    kind: 'zoom',
    bounds: [
      [Math.min(...xs), Math.min(...ys)],
      [Math.max(...xs), Math.max(...ys)],
    ],
    pxPerUnit: FINGER / Math.max(closest, 1e-6),
  };
}

const outlines = new WeakMap<SmallShape, Point[][]>();

/** A shape's rings, read from its path data (`M…L…Z`, as d3-geo writes it). */
function outlineOf(shape: SmallShape): Point[][] {
  let rings = outlines.get(shape);
  if (!rings) {
    rings = shape.d
      .split('M')
      .filter(Boolean)
      .map((ring) =>
        ring
          .replace('Z', '')
          .split('L')
          .map((p) => p.split(',').map(Number) as Point),
      );
    outlines.set(shape, rings);
  }
  return rings;
}

/** Map units from a point to the nearest edge of any part of the shape. */
function distanceToEdge(shape: SmallShape, [x, y]: Point, around: number | undefined): number {
  let nearest = Infinity;
  for (const ring of outlineOf(shape)) {
    ring.forEach(([ax, ay], i) => {
      const [bx, by] = ring[(i + 1) % ring.length];
      const [dx, dy] = [bx - ax, by - ay];
      const [px, py] = [sideways(x - ax, around), y - ay];
      const t = (px * dx + py * dy) / (dx * dx + dy * dy || 1);
      const along = Math.max(0, Math.min(1, t));
      nearest = Math.min(nearest, Math.hypot(px - along * dx, py - along * dy));
    });
  }
  return nearest;
}
