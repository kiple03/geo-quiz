import type { GlobeMap } from '../../data/progress';
import type { Country } from '../../data/types';
import type { GlobeFill, GlobePaint } from '../../game/globe/paintGlobe';
import { REGIONS } from '../../game/regions';
import type { GlobePlaces } from './globePlaces';
import { globeCountries, shadesFor, stateOf } from './states';

/** A fill by its CSS (progress.css), before its colours are read from the page. */
export interface FillStyle {
  className: string;
  /** The region's `--tint-*`, for a discovered country. */
  tint?: string;
  hatched?: boolean;
  ids: string[];
}

/** The globe's fills: not yet, spotted, and the discovered ones by region and shade. */
export function fillStyles(map: GlobeMap, countries: readonly Country[]): FillStyle[] {
  const own = globeCountries(countries);
  const shades = shadesFor(own);
  const fills = new Map<string, FillStyle>();
  const add = (key: string, style: Omit<FillStyle, 'ids'>, id: string) => {
    if (!fills.has(key)) fills.set(key, { ...style, ids: [] });
    fills.get(key)!.ids.push(id);
  };
  for (const { id, region } of own) {
    const state = stateOf(map, id);
    if (state === 'notYet') add(state, { className: 'found-ground' }, id);
    else if (state === 'spotted') add(state, { className: 'found-ground', hatched: true }, id);
    else {
      const tint = REGIONS.find((r) => r.name === region)?.tint;
      const className = `found-tint found-tint--${shades.get(id)}`;
      add(`${tint} ${className}`, { className, tint }, id);
    }
  }
  return [...fills.values()];
}

/** The styles' colours as the canvas takes them, read from the page. */
function readFills(layer: HTMLElement, styles: readonly FillStyle[]) {
  const probe = document.createElement('i');
  layer.append(probe);
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    return getComputedStyle(probe).color;
  };
  const fills = styles.map(({ className, tint, hatched, ids }): GlobeFill => {
    probe.className = className;
    probe.style.setProperty('--found-region', tint ? `var(--tint-${tint})` : null);
    return {
      color: read('--found-fill'),
      hatch: hatched ? read('--found-pencil') : undefined,
      ids,
    };
  });
  const line = read('--map-coast');
  probe.remove();
  return { fills, line };
}

/** Everything of the paint that stays the same while the globe turns. */
export function paintFor(
  layer: HTMLElement,
  styles: readonly FillStyle[],
  { places }: GlobePlaces,
): Pick<GlobePaint, 'fills' | 'dots' | 'line'> {
  const dots = styles.flatMap(({ ids }, fill) =>
    ids.flatMap((id) => {
      const place = places.get(id);
      return place?.small ? [{ id, at: place.at, breadth: place.breadth, fill }] : [];
    }),
  );
  return { ...readFills(layer, styles), dots };
}
