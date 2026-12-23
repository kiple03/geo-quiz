import type { FoundState, GlobeGame, GlobeMap } from '../../../data/progress';
import type { Country } from '../../../data/types';
import { REGIONS } from '../../../game/regions';
import { globeCountries, shadesFor, SHADES } from '../states';
import type { LandLook } from './paintLand';

/** The globe's colours (progress.css), read from the page: canvases know no variables. */
export interface GlobeColors {
  night: boolean;
  /** `[red, green, blue]`, 0 to 1. */
  sea: Rgb;
  seaGlow: Rgb;
  landGlow: Rgb;
  ground: Rgb;
  pencil: Rgb;
  quiet: Rgb;
  ink: Rgb;
  grid: Rgb;
  letter: Rgb;
  /** Round names, and the text on `ink`. */
  halo: Rgb;
  /** By `AtlasTint`, then by shade. */
  tints: Readonly<Record<string, readonly Rgb[]>>;
}
export type Rgb = readonly [number, number, number];

const mix = (a: Rgb, b: Rgb, share: number): Rgb => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
];

/** How much of `--globe-shade-<n>` is in a region's colour, by shade: neighbours differ. */
const SHADE_SHARES = [0, 0.24, 0.16, 0.2];

export function readGlobeColors(layer: HTMLElement, night: boolean): GlobeColors {
  const probe = document.createElement('i');
  layer.append(probe);
  const read = (name: string): Rgb => {
    probe.style.color = `var(--globe-${name})`;
    const [r = 0, g = 0, b = 0] =
      getComputedStyle(probe)
        .color.match(/[\d.]+/g)
        ?.map(Number) ?? [];
    return [r / 255, g / 255, b / 255];
  };
  const shades = Array.from({ length: SHADES }, (_, i) =>
    i ? read(`shade-${i}`) : ([0, 0, 0] as Rgb),
  );
  const colors: GlobeColors = {
    night,
    sea: read('sea'),
    seaGlow: read('sea-glow'),
    landGlow: read('land-glow'),
    ground: read('ground'),
    pencil: read('pencil'),
    quiet: read('quiet'),
    ink: read('ink'),
    grid: read('grid'),
    letter: read('letter'),
    halo: read('halo'),
    tints: Object.fromEntries(
      REGIONS.map(({ tint }) => {
        const color = read(tint);
        return [tint, shades.map((shade, i) => mix(color, shade, SHADE_SHARES[i]))];
      }),
    ),
  };
  probe.remove();
  return colors;
}

export const cssOf = ([r, g, b]: Rgb, opacity = 1) =>
  `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${opacity})`;

/** How the land looks for a player's map of one game. */
export function landLook(
  colors: GlobeColors,
  countries: readonly Country[],
  map: GlobeMap,
  game: GlobeGame,
): LandLook {
  const own = globeCountries(countries);
  const shades = shadesFor(own);
  const tintOf = new Map(REGIONS.map((region) => [region.name, region.tint]));
  return {
    tints: Object.fromEntries(
      own.map(({ id, region }) => [
        id,
        cssOf(colors.tints[tintOf.get(region) ?? '']?.[shades.get(id)!] ?? colors.quiet),
      ]),
    ),
    states: Object.fromEntries(map) as Record<string, FoundState>,
    regionOf: Object.fromEntries(own.map(({ id, region }) => [id, region])),
    flags: game === 'flags',
    quiet: cssOf(colors.quiet),
    ground: cssOf(colors.ground),
    pencil: cssOf(colors.pencil),
    ink: cssOf(colors.ink),
    sea: cssOf(colors.sea),
    shade: colors.night ? 'rgb(20 18 14 / 0.22)' : 'transparent',
  };
}
