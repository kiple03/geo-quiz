import { merge, mesh } from 'topojson-client';
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification';
import type { WorldTopology } from '../data/types';
import { pathFor, type MapShape } from './geometry';
import type { LandPath } from './paper/land';

/** Antarctica: its cut has no coast of its own (ADR 0043). */
const ANTARCTICA = 'ATA';

const lands = new WeakMap<WorldTopology, Required<Pick<LandPath, 'd' | 'coast'>>>();

/**
 * The world's land as one shape, and its coast, so that no border gives a country away (hard mode
 * of Fill the map, ADR 0047; Overland, ADR 0080). Worked out once, and the same object each time,
 * so the paper map (ADR 0048) knows that nothing has changed.
 */
export function blankLand(world: WorldTopology, shapes: readonly MapShape[]) {
  const known = lands.get(world);
  if (known) return known;
  const topology = world as unknown as Topology<{ world: GeometryCollection }>;
  const all = topology.objects.world.geometries.filter(
    (g): g is Polygon | MultiPolygon => g.type === 'Polygon' || g.type === 'MultiPolygon',
  );
  // Lines with land on one side only, except Antarctica's cut; its own coast instead.
  const outline = pathFor(
    mesh(topology, topology.objects.world, (a, b) => a === b && a.id !== ANTARCTICA),
  );
  const antarctica = shapes.find((s) => s.id === ANTARCTICA)?.coast ?? '';
  const land = { d: pathFor(merge(topology, all)), coast: `${outline}${antarctica}` };
  lands.set(world, land);
  return land;
}
