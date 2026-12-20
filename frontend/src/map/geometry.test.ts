import worldRaw from '../../public/data/world.topo.json?raw';
import { parseWorld } from '../data/validate';
import { fixtureWorld } from '../test/fixtures';
import {
  getMapGeometry,
  MAP_WIDTH,
  partBoundsAt,
  projectBox,
  toLonLat,
  toMapPoint,
} from './geometry';

describe('getMapGeometry', () => {
  it('projects one shape per geometry, in a viewBox about 1.5 times as wide as high', () => {
    const geometry = getMapGeometry(fixtureWorld);
    expect(geometry.shapes.map((s) => s.id)).toEqual(['AAA', 'BBB', 'NEU']);
    expect(geometry.width).toBe(MAP_WIDTH);
    expect(geometry.height).toBeGreaterThan(650);
    expect(geometry.height).toBeLessThan(670);
  });

  it('is cached per topology', () => {
    expect(getMapGeometry(fixtureWorld)).toBe(getMapGeometry(fixtureWorld));
  });

  // A shape with the wrong winding order is drawn as "the whole globe except the shape".
  it('gives the fixture squares small areas (correct winding)', () => {
    const { shapes, width, height } = getMapGeometry(fixtureWorld);
    for (const shape of shapes) {
      expect(shape.area).toBeGreaterThan(0);
      expect(shape.area).toBeLessThan((width * height) / 100);
    }
  });

  it('gives each shape its bounds and a centroid inside them', () => {
    const [a] = getMapGeometry(fixtureWorld).shapes;
    const [[x0, y0], [x1, y1]] = a.bounds;
    expect(x1).toBeGreaterThan(x0);
    expect(y1).toBeGreaterThan(y0);
    const [cx, cy] = a.centroid;
    expect(cx).toBeGreaterThan(x0);
    expect(cx).toBeLessThan(x1);
    expect(cy).toBeGreaterThan(y0);
    expect(cy).toBeLessThan(y1);
  });

  describe('projectBox', () => {
    it('gives the bounds of a lon/lat box, the same as a shape that fills it', () => {
      // AAA is the square 0–10°E, 0–10°N.
      const [aaa] = getMapGeometry(fixtureWorld).shapes;
      const [[x0, y0], [x1, y1]] = projectBox([
        [0, 0],
        [10, 10],
      ]);
      expect(x0).toBeCloseTo(aaa.bounds[0][0], 6);
      expect(y0).toBeCloseTo(aaa.bounds[0][1], 6);
      expect(x1).toBeCloseTo(aaa.bounds[1][0], 6);
      expect(y1).toBeCloseTo(aaa.bounds[1][1], 6);
    });

    it("goes on past the map's width for a box across its cut", () => {
      const [[x0], [x1]] = projectBox([
        [110, -48],
        [205, 22],
      ]);
      expect(x1).toBeGreaterThan(MAP_WIDTH);
      expect(x1 - x0).toBeCloseTo((95 / 360) * MAP_WIDTH, 6);
    });
  });

  it('turns points into degrees and back, on any copy of the map', () => {
    for (const lonLat of [
      [0, 0],
      [-168, 65],
      [179, -17],
      [-172, -13.5],
      [100, 80],
    ] as [number, number][]) {
      const [x, y] = toMapPoint(lonLat);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(MAP_WIDTH);
      for (const copy of [-1, 0, 2]) {
        const [lon, lat] = toLonLat([x + copy * MAP_WIDTH, y]);
        expect(lon).toBeCloseTo(lonLat[0], 6);
        expect(lat).toBeCloseTo(lonLat[1], 6);
      }
    }
  });

  describe('with the real world map', () => {
    const geometry = getMapGeometry(parseWorld(JSON.parse(worldRaw)));
    const byId = new Map(geometry.shapes.map((s) => [s.id, s]));

    it('draws every shape inside the map with a plausible size', () => {
      const mapArea = geometry.width * geometry.height;
      for (const shape of geometry.shapes) {
        expect(shape.d, shape.id).not.toBe('');
        expect(shape.area, shape.id).toBeGreaterThan(0);
        expect(shape.area, shape.id).toBeLessThan(mapArea / 4);
      }
    });

    it('puts the label point on the main part of a country with far-off parts', () => {
      // SVG y grows downwards, so "north of" means a smaller y.
      // Alaska pulls the US centroid north; the label point is in the contiguous states.
      const usa = byId.get('USA')!;
      expect(usa.labelPoint[1]).toBeGreaterThan(usa.centroid[1]);

      // French Guiana pulls France's centroid south-west, towards Spain. The label point is
      // where France is: north-east of Spain.
      const fra = byId.get('FRA')!;
      const esp = byId.get('ESP')!;
      expect(fra.centroid[1]).toBeGreaterThan(fra.labelPoint[1] + 5);
      expect(fra.centroid[0]).toBeLessThan(fra.labelPoint[0] - 5);
      expect(fra.labelPoint[0]).toBeGreaterThan(esp.labelPoint[0]);
      expect(fra.labelPoint[1]).toBeLessThan(esp.labelPoint[1]);
      // Its label bounds are those of metropolitan France, not France with Guiana.
      const width = ([[x0], [x1]]: [[number, number], [number, number]]) => x1 - x0;
      expect(width(fra.labelBounds)).toBeLessThan(width(fra.bounds) / 5);
    });

    it('draws Russia and Fiji in one piece across 180°', () => {
      const [x180] = toMapPoint([180, 0]);
      const { bounds } = byId.get('RUS')!;
      expect(bounds[0][0]).toBeLessThan(x180 - 400);
      expect(bounds[1][0]).toBeGreaterThan(x180 + 25);
      for (const id of ['RUS', 'FJI']) {
        // No side along 180° (d3-geo writes three decimals), but for a coast's odd km.
        const points = byId
          .get(id)!
          .d.split(/[MLZ]/)
          .map((point) => point.split(',').map(Number));
        const on180 = ([x]: number[]) => Math.abs(x - x180) < 0.003;
        const sides = points.flatMap((point, i) => {
          const next = points[i + 1];
          return next && on180(point) && on180(next) ? [Math.abs(next[1] - point[1])] : [];
        });
        expect(Math.max(0, ...sides), id).toBeLessThan(0.1);
      }
    });

    it("cuts no shape but Antarctica's, whose cut is no coast", () => {
      expect(geometry.shapes.filter((s) => s.coast).map((s) => s.id)).toEqual(['ATA']);
      const { coast, d } = byId.get('ATA')!;
      const xs = (path: string) =>
        path
          .split(/[MLZ]/)
          .filter(Boolean)
          .map((point) => point.split(',').map(Number));
      // Its land goes on below the map, its coast doesn't.
      expect(xs(d).some(([, y]) => y > 2 * geometry.height)).toBe(true);
      expect(xs(coast!).every(([, y]) => y < geometry.height)).toBe(true);
      // Nor does the coast go over the cut; the land does, but not where it meets the sea.
      expect(xs(coast!).every(([x]) => x > -0.01 && x < MAP_WIDTH + 0.01)).toBe(true);
      const [west, east] = [(x: number) => x < -0.01, (x: number) => x > MAP_WIDTH + 0.01];
      for (const over of [west, east]) {
        const beyond = xs(d).filter(([x]) => over(x));
        expect(beyond.length).toBeGreaterThan(0);
        const coastAtCut = xs(coast!).filter(([x]) => Math.min(x, MAP_WIDTH - x) < 0.01);
        for (const [, y] of beyond) {
          expect(Math.min(...coastAtCut.map(([, at]) => Math.abs(at - y)))).toBeGreaterThan(0.02);
        }
      }
    });
  });
});

describe('partBoundsAt', () => {
  // Two islands: a large one at 0–20°E and a small one at 40–42°E.
  const islands = parseWorld({
    type: 'Topology',
    arcs: [
      [
        [0, 0],
        [0, 20],
        [20, 20],
        [20, 0],
        [0, 0],
      ],
      [
        [40, 0],
        [40, 2],
        [42, 2],
        [42, 0],
        [40, 0],
      ],
    ],
    objects: {
      world: {
        type: 'GeometryCollection',
        geometries: [{ type: 'MultiPolygon', id: 'KKK', arcs: [[[0]], [[1]]] }],
      },
    },
  });
  const width = (box: [[number, number], [number, number]] | undefined) =>
    box ? box[1][0] - box[0][0] : NaN;

  it('gives the part holding the point, not the largest', () => {
    const [shape] = getMapGeometry(islands).shapes;
    const small = partBoundsAt(islands, 'KKK', [41, 1]);
    expect(width(small)).toBeLessThan(width(shape.labelBounds) / 5);
    expect(small?.[0][0]).toBeGreaterThan(shape.labelBounds[1][0]);
  });

  it('gives the nearest part for a point on none of them', () => {
    expect(partBoundsAt(islands, 'KKK', [44, 1])).toEqual(partBoundsAt(islands, 'KKK', [41, 1]));
  });

  it('finds Port Vila’s island, not Vanuatu’s largest', () => {
    const world = parseWorld(JSON.parse(worldRaw));
    const vanuatu = getMapGeometry(world).shapes.find((shape) => shape.id === 'VUT');
    const portVila: [number, number] = [168.317, -17.733];
    const efate = partBoundsAt(world, 'VUT', portVila);
    const [x, y] = toMapPoint(portVila);
    expect(efate).not.toEqual(vanuatu?.labelBounds);
    expect(x).toBeGreaterThanOrEqual(efate![0][0]);
    expect(x).toBeLessThanOrEqual(efate![1][0]);
    expect(y).toBeGreaterThanOrEqual(efate![0][1]);
    expect(y).toBeLessThanOrEqual(efate![1][1]);
  });

  it('gives nothing for an unknown id', () => {
    expect(partBoundsAt(islands, 'ZZZ', [41, 1])).toBeUndefined();
  });
});
