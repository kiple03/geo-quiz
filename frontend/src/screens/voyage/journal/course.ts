import type { VoyageDay } from '../../../data/voyage';
import { PAGE_HEIGHT, PAGE_WIDTH, SLOTS, weekOf, type Week } from './layout';

/**
 * The red line in the journal: a course from stamp to stamp. It runs from the middle of one to
 * the middle of the next, and is drawn only where none of them lies, so it ends just at their
 * edges whatever their shapes. On the whole spread, `PAGE_WIDTH` × twice `PAGE_HEIGHT`.
 */
type Point = readonly [x: number, y: number];
/** A Bézier curve, or several after each other: the start, then three points for each. */
type Leg = readonly Point[];
/** Whether the line can be seen there. */
type Free = (point: Point) => boolean;

/** To each day of a week from the one before; the first comes from the page before. */
const LEGS: readonly Leg[] = [
  [
    [-10, 262],
    [30, 250],
    [70, 215],
    [147, 117],
  ],
  [
    [147, 117],
    [225, 205],
    [310, 20],
    [408, 144],
  ],
  [
    [408, 144],
    [345, 300],
    [250, 190],
    [150, 355],
  ],
  [
    [150, 355],
    [235, 450],
    [330, 270],
    [441, 371],
  ],
  [
    [441, 371],
    [470, 540],
    [290, 500],
    [168, 675],
  ],
  [
    [168, 675],
    [170, 850],
    [265, 760],
    [360, 867],
  ],
  [
    [360, 867],
    [520, 905],
    [585, 760],
    [450, 635],
  ],
];
/** On to the next page, from a page's last day: a month's last page can end anywhere. */
const ONWARD: readonly Leg[] = [
  [
    [147, 117],
    [230, 260],
    [440, 260],
    [612, 230],
  ],
  [
    [408, 144],
    [480, 210],
    [540, 160],
    [612, 190],
  ],
  [
    [150, 355],
    [270, 460],
    [440, 300],
    [612, 372],
  ],
  [
    [441, 371],
    [500, 440],
    [570, 380],
    [612, 420],
  ],
  [
    [168, 675],
    [300, 760],
    [450, 600],
    [612, 690],
  ],
  [
    [360, 867],
    [470, 900],
    [540, 800],
    [612, 740],
  ],
  [
    [450, 635],
    [530, 700],
    [560, 640],
    [612, 668],
  ],
];

/** The same past a day in between that a day off was used for, by that day's place in the week. */
const PAST: readonly Leg[] = [
  [
    [-10, 248],
    [80, 222],
    [260, 250],
    [408, 144],
  ],
  [
    [147, 117],
    [70, 230],
    [70, 250],
    [150, 355],
  ],
  [
    [408, 144],
    [510, 250],
    [510, 270],
    [441, 371],
  ],
  [
    [150, 355],
    [100, 470],
    [120, 540],
    [168, 675],
  ],
  [
    [441, 371],
    [470, 540],
    [304, 560],
    [304, 680],
    [304, 760],
    [330, 800],
    [360, 867],
  ],
  [
    [168, 675],
    [290, 690],
    [330, 670],
    [450, 635],
  ],
];

/** From a stamp's edge to the line (page px). */
const GAP = 6;
/** The question mark and the date of a day to come, round their middle. */
const WAITING = { x: 72, y: 74 };
/** A leg is looked at in so many places. */
const STEPS = 240;
/** Shorter pieces are left out. */
const LEAST = 6;

/**
 * The lines to a day, or to the day to come, and the weeks they lie on: only when the day before
 * was travelled too, or saved by a day off.
 */
function legsTo(
  days: readonly VoyageDay[],
  weeks: readonly Week[],
  index: number,
): { week: number; leg: Leg }[] {
  if (days[index]?.missed) return [];
  const week = weekOf(weeks, index);
  const slot = index - weeks[week].from;
  /** Off the page before this week's, from the day so many before its last one. */
  const onward = (before = 0) => {
    const last = weeks[week - 1];
    const leg = last && ONWARD[last.to - last.from - 1 - before];
    return leg ? [{ week: week - 1, leg }] : [];
  };
  const before = days[index - 1];
  if (before?.dayOff) {
    if (days[index - 2]?.missed !== false) return [];
    if (slot === 0) return [...onward(1), { week, leg: LEGS[0] }];
    const past = { week, leg: PAST[slot - 1] };
    return slot === 1 ? [...onward(), past] : [past];
  }
  if (before?.missed) return [];
  return [...(slot === 0 ? onward() : []), { week, leg: LEGS[slot] }];
}

/** The line to a day on a week's spread, as an SVG path; null where there is none. */
export function courseTo(
  days: readonly VoyageDay[],
  weeks: readonly Week[],
  index: number,
  week: number,
): string | null {
  const free = freeOn(days, weeks[week]);
  const path = legsTo(days, weeks, index)
    .filter((part) => part.week === week)
    .map(({ leg }) => seen(leg, free))
    .join('');
  return path || null;
}

/** The lines between a week's days, and on to the next one's. */
export function courses(
  days: readonly VoyageDay[],
  weeks: readonly Week[],
  week: number,
): string[] {
  const { from, to } = weeks[week];
  // Past a day off on the next page, the line to the day after it leaves this one.
  return Array.from({ length: to - from + 2 }, (_, i) => from + i)
    .filter((index) => index < days.length)
    .flatMap((index) => courseTo(days, weeks, index, week) ?? []);
}

/** Where on a week's spread neither a stamp lies nor one is waited for. */
function freeOn(days: readonly VoyageDay[], { from, to }: Week): Free {
  const places = SLOTS.slice(0, to - from).map(({ half, stamp }, i): Free => {
    const index = from + i;
    const x = (stamp.x / 100) * PAGE_WIDTH;
    const y = (stamp.y / 100 + (half === 'low' ? 1 : 0)) * PAGE_HEIGHT;
    if (index >= days.length) {
      return ([px, py]) => Math.hypot((px - x) / WAITING.x, (py - y) / WAITING.y) > 1;
    }
    // No line goes by a missed day.
    if (days[index].missed) return () => true;
    const pressed = days[index].stamp;
    const size = (pressed.width / 100) * PAGE_WIDTH;
    const turn = (stamp.turn * Math.PI) / 180;
    const outline = pressed.outline.map(([a, b]): Point => [
      x + (a * Math.cos(turn) - b * Math.sin(turn)) * size,
      y + (a * Math.sin(turn) + b * Math.cos(turn)) * size,
    ]);
    return (point) => !isIn(outline, point) && distance(outline, point) > GAP;
  });
  return (point) => places.every((place) => place(point));
}

const isIn = (outline: readonly Point[], [x, y]: Point) =>
  outline.reduce((inside, [ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside;
  }, false);

const distance = (outline: readonly Point[], [x, y]: Point) =>
  Math.min(
    ...outline.map(([ax, ay], i) => {
      const [bx, by] = outline[(i + 1) % outline.length];
      const [dx, dy] = [bx - ax, by - ay];
      const along = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1);
      const t = Math.min(1, Math.max(0, along));
      return Math.hypot(x - ax - t * dx, y - ay - t * dy);
    }),
  );

/** The pieces of a leg that can be seen. */
function seen(leg: Leg, free: Free): string {
  const pieces: Point[][] = [];
  let piece: Point[] = [];
  const end = () => {
    if (length(piece) > LEAST) pieces.push(piece);
    piece = [];
  };
  for (const point of pointsOf(leg)) {
    if (free(point)) piece.push(point);
    else end();
  }
  end();
  return pieces
    .map((points) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`)
    .join('');
}

const length = (points: readonly Point[]) =>
  points.reduce((sum, [x, y], i) => {
    const [px, py] = points[Math.max(0, i - 1)];
    return sum + Math.hypot(x - px, y - py);
  }, 0);

function pointsOf(leg: Leg): Point[] {
  const curves = (leg.length - 1) / 3;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const at = Math.min(curves - 1, Math.floor((i / STEPS) * curves));
    const t = (i / STEPS) * curves - at;
    const [a, b, c, d] = leg.slice(at * 3, at * 3 + 4);
    const on = (axis: 0 | 1) =>
      a[axis] * (1 - t) ** 3 +
      3 * b[axis] * t * (1 - t) ** 2 +
      3 * c[axis] * t ** 2 * (1 - t) +
      d[axis] * t ** 3;
    return [on(0), on(1)];
  });
}
