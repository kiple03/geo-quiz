import type { Craft, Ride, Stop, Stretch } from '../../../data/voyage';
import boatBackUrl from './boat-back.webp';
import boatFrontUrl from './boat-front.webp';
import camelsUrl from './camels.webp';
import carUrl from './car.webp';
import crewUrl from './crew.webp';
import horsesUrl from './horses.webp';
import sledgeUrl from './sledge.webp';

/** Heights on the painting: the water, a dock's planks, and the ground. */
export const SEA = 693;
export const DOCK = 641;
export const LAND = 667;
export const SNOW = 672;

/** The crew: red, blue and green. */
export const CREW = [0, 1, 2] as const;
/** Where each stands when they are on foot. */
export const ON_FOOT = [62, 0, -62] as const;

/**
 * A sheet of pictures, all the same size, on the painting's scale. Its rows are six steps, then
 * `STILL`: a person standing, or a ride without its crew. Its columns are the crew, or there is
 * only one.
 */
export interface Sheet {
  url: string;
  width: number;
  height: number;
  columns: number;
  rows: number;
  /** The place in a picture that stands on the ground. */
  middle: number;
  foot: number;
}
export const STILL = 6;

export const CREW_SHEET: Sheet = {
  url: crewUrl,
  width: 64,
  height: 92,
  columns: 3,
  rows: 7,
  middle: 32,
  foot: 84,
};

/** Shows one picture of a sheet. */
export const pictureAt = (sheet: Sheet, row: number, column = 0) =>
  `${sheet.columns > 1 ? (column / (sheet.columns - 1)) * 100 : 0}% ${(row / (sheet.rows - 1)) * 100}%`;

export const sheetSize = (sheet: Sheet) => `${sheet.columns * 100}% ${sheet.rows * 100}%`;

/** The picture of a step at `x`: a new one every `stride` px, so no foot slides. */
export const stepAt = (x: number, stride: number) => ((Math.floor(x / stride) % 6) + 6) % 6;

/** The crew's steps. */
export const STRIDE = 14;

interface RideInfo {
  /** Where each sits or stands: from the ride's middle, and on the painting. */
  seats: readonly (readonly [dx: number, y: number])[];
  ground: number;
  /** In px of the painting a second, and how long it takes to get there and to stop. */
  speed: number;
  gentle: number;
  /** Null for the boat: its crew is drawn one by one. */
  sheet: Sheet | null;
  /** One animal for each; otherwise one ride for all. */
  herd: boolean;
  /**
   * A car: the crew is drawn in it, so the pictures from `STILL` on are for who is aboard (1 for
   * the first, 2 for the second, 4 for the third, added up), and it rocks on the grass.
   */
  car?: true;
  stride: number;
}

const HERD = [140, 0, -140] as const;

export const RIDES: Record<Ride, RideInfo> = {
  boat: {
    seats: [
      [46, SEA - 16],
      [0, SEA - 10],
      [-48, SEA - 16],
    ],
    ground: SEA,
    speed: 410,
    gentle: 1.6,
    sheet: null,
    herd: false,
    stride: STRIDE,
  },
  sledge: {
    seats: [
      [-69, SNOW - 22],
      [-108, SNOW - 22],
      [-162, SNOW - 6],
    ],
    ground: SNOW,
    speed: 230,
    gentle: 0.9,
    sheet: { url: sledgeUrl, width: 346, height: 92, columns: 1, rows: 7, middle: 178, foot: 84 },
    herd: false,
    stride: 15,
  },
  camels: {
    seats: HERD.map((dx) => [dx, LAND - 66] as const),
    ground: LAND,
    speed: 230,
    gentle: 1.1,
    sheet: { url: camelsUrl, width: 170, height: 169, columns: 3, rows: 7, middle: 85, foot: 161 },
    herd: true,
    stride: 14,
  },
  car: {
    seats: [
      [-9, LAND - 45],
      [-45, LAND - 53],
      [-82, LAND - 60],
    ],
    ground: LAND,
    speed: 400,
    gentle: 1.5,
    sheet: { url: carUrl, width: 232, height: 154, columns: 1, rows: 14, middle: 124, foot: 140 },
    herd: false,
    car: true,
    // Less than a wheel's spoke.
    stride: 4.1,
  },
  horses: {
    seats: HERD.map((dx) => [dx, LAND - 42] as const),
    ground: LAND,
    speed: 320,
    gentle: 1.1,
    sheet: { url: horsesUrl, width: 170, height: 139, columns: 3, rows: 7, middle: 85, foot: 131 },
    herd: true,
    stride: 17,
  },
};

export const clamp = (t: number) => Math.min(1, Math.max(0, t));
export const gently = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));

interface CraftInfo {
  seats: RideInfo['seats'];
  /** On the painting, from its middle: its picture, and the crew's to lay over it. */
  box: Box;
  crewBox: Box;
  /** The part of the crew's picture that each of them is in: from the left, in percent. */
  parts: readonly (readonly [from: number, to: number])[];
  /** Over all of the way, in px of the painting a second. */
  speed: number;
  /** The share of the way after a share of the time. */
  pace: (t: number) => number;
  /** How high it goes, and how long it rises and sinks. */
  height: number;
  rise: number;
}
interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const CRAFTS: Record<Craft['kind'], CraftInfo> = {
  balloon: {
    seats: [
      [38, LAND - 27],
      [0, LAND - 27],
      [-38, LAND - 27],
    ],
    box: { left: -146, top: 223.5, width: 290, height: 455 },
    crewBox: { left: -66, top: 555.5, width: 126, height: 72 },
    parts: [
      [64, 100],
      [37, 64],
      [0, 37],
    ],
    speed: 189,
    pace: (t) => (gently(t) + clamp((t - 0.055) / 0.89)) / 2,
    height: 150,
    rise: 3.8,
  },
  train: {
    seats: [
      [-85, 640],
      [-136, 640],
      [-188, 640],
    ],
    box: { left: -240, top: 538, width: 389, height: 136 },
    crewBox: { left: -204, top: 556, width: 148, height: 120 },
    parts: [
      [68, 100],
      [35, 68],
      [0, 35],
    ],
    speed: 233,
    pace: (t) => gently(t) * 0.35 + clamp(t) * 0.65,
    height: 0,
    rise: 0,
  },
};

/** Where they sit and how fast it goes, for what they travel with; null on foot. */
export const carrierOf = ({ ride, craft }: Pick<Stretch, 'ride' | 'craft'>) =>
  craft ? CRAFTS[craft.kind] : ride && RIDES[ride];

/** The picture of the sledge or the car: `aboard` is who is on it, `step` null while it stands. */
export function teamPicture(ride: Ride, aboard: readonly boolean[], step: number | null): number {
  const all = aboard.every(Boolean);
  if (all && step !== null) return step;
  if (RIDES[ride].car) return STILL + aboard.reduce((sum, on, i) => sum + (on ? 2 ** i : 0), 0);
  return all ? 0 : STILL;
}

/** The boat in two pictures: the crew stands between them. */
export const BOAT = [boatBackUrl, boatFrontUrl] as const;

/** The crew and these rides: loaded before they are shown. */
export const ridePictures = (way: readonly Pick<Stretch, 'ride'>[]): string[] => [
  crewUrl,
  ...way.flatMap(({ ride }) => (ride ? (RIDES[ride].sheet?.url ?? BOAT) : [])),
];

/** The balloon or train of a day: loaded before it sets off, and later only where it is looked at. */
export const craftPictures = (stops: readonly Pick<Stop, 'craft'>[]): string[] =>
  stops.flatMap(({ craft }) => (craft ? [craft.url, craft.crewUrl] : []));
