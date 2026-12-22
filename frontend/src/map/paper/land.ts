import type { CountryDetail } from '../detail';
import { MAP_HEIGHT, type MapBounds, type MapShape } from '../geometry';

/** A piece of land as the paper map's coast is drawn from it. */
export interface LandPath {
  /** SVG path data of its fill, in map units. */
  d: string;
  /** The lines to ink, if not the fill's outline: Antarctica's, whose land ends at the cut. */
  coast?: string;
  /** Path data that leaves out a cut country's loaded pieces (`CountryDetail.clip`). */
  clip?: string;
  /** Where it is, if known: land out of view isn't drawn. */
  bounds?: MapBounds;
}

const whole = new WeakMap<readonly MapShape[], readonly LandPath[]>();

/**
 * All land as a map shows it: its own shapes, or the finer detail (ADR 0042). The same list
 * each time while no detail is shown, so a new map can tell nothing has changed.
 */
export function landOf(
  shapes: readonly MapShape[],
  detail?: ReadonlyMap<string, CountryDetail>,
): readonly LandPath[] {
  if (detail && detail.size > 0) return shapes.flatMap((s) => shapeLand(s, detail.get(s.id)));
  let land = whole.get(shapes);
  if (!land) {
    land = shapes.flatMap((s) => shapeLand(s, undefined));
    whole.set(shapes, land);
  }
  return land;
}

function shapeLand(
  { d, coast, bounds }: MapShape,
  finer: CountryDetail | undefined,
): readonly LandPath[] {
  if (!finer) {
    // Antarctica's land goes on below the map (geometry.ts).
    const [topLeft, [right, bottom]] = bounds;
    return [{ d, coast, bounds: [topLeft, [right, coast ? MAP_HEIGHT * 2 : bottom]] }];
  }
  if (!finer.clip) return [{ d: finer.fill }];
  return [{ d, coast, clip: finer.clip }, { d: finer.fill }];
}
