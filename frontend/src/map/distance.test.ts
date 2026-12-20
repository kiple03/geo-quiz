import worldRaw from '../../public/data/world.topo.json?raw';
import { parseWorld } from '../data/validate';
import { fixtureWorld } from '../test/fixtures';
import { compassDirection, formatKm, missDistance } from './distance';
import { getMapGeometry, toMapPoint } from './geometry';

/** A lon/lat as a viewBox point on the fixture map. */
const at = (lon: number, lat: number) => toMapPoint([lon, lat]);

describe('compassDirection', () => {
  it('gives the nearest of eight compass points', () => {
    expect(compassDirection([0, 0], [0, 10])).toBe('north');
    expect(compassDirection([0, 0], [10, 10])).toBe('north-east');
    expect(compassDirection([0, 0], [10, 0])).toBe('east');
    expect(compassDirection([0, 0], [0, -10])).toBe('south');
    expect(compassDirection([0, 0], [-10, 0])).toBe('west');
    expect(compassDirection([0, 0], [-10, -10])).toBe('south-west');
  });
});

describe('missDistance', () => {
  it('measures along the globe to the nearest edge, not to a corner', () => {
    // From 25°E 5°N to AAA (0–10°E, 0–10°N): the nearest point is in the middle of
    // AAA's east edge, 15° of longitude west, about 1 660 km.
    const miss = missDistance(fixtureWorld, 'AAA', at(25, 5))!;
    expect(miss.direction).toBe('west');
    expect(miss.km).toBeGreaterThan(1640);
    expect(miss.km).toBeLessThan(1680);
    // The line ends on the edge, near 10°E 5°N (a little north: on the globe, the
    // shortest way to a meridian bends towards the pole).
    const [x, y] = at(10, 5);
    expect(miss.edge[0]).toBeCloseTo(x, 0);
    expect(Math.abs(miss.edge[1] - y)).toBeLessThan(2);
  });

  it('draws the line the short way, across 180°', () => {
    const world = parseWorld(JSON.parse(worldRaw));
    // From Fiji's main island (178°E) to Samoa (172°W).
    const from = toMapPoint([178, -17.8]);
    const miss = missDistance(world, 'WSM', from)!;
    expect(miss.km).toBeLessThan(1500);
    expect(miss.direction).toMatch(/east/);
    expect(miss.edge[0]).toBeGreaterThan(from[0]);
    expect(miss.edge[0] - from[0]).toBeLessThan(40);
  });

  it("draws it on over the map's cut", () => {
    const world = parseWorld(JSON.parse(worldRaw));
    // From Alaska (165°W, at the map's left) to Russia, which is at its right.
    const from = toMapPoint([-165, 66]);
    const miss = missDistance(world, 'RUS', from)!;
    expect(miss.direction).toBe('west');
    expect(miss.edge[0]).toBeLessThan(0);
    expect(from[0] - miss.edge[0]).toBeLessThan(20);
  });

  it('is never under 1 km', () => {
    expect(missDistance(fixtureWorld, 'AAA', at(10.000001, 5))!.km).toBe(1);
  });

  it('is null for a shape that does not exist', () => {
    expect(missDistance(fixtureWorld, 'ZZZ', at(25, 5))).toBeNull();
  });

  it('counts every part of a country on the real map', () => {
    const world = parseWorld(JSON.parse(worldRaw));
    const shapes = new Map(getMapGeometry(world).shapes.map((s) => [s.id, s]));
    // From Brazil, France is near: French Guiana is next door.
    const fromBrazil = missDistance(world, 'FRA', shapes.get('BRA')!.labelPoint)!;
    expect(fromBrazil.km).toBeLessThan(3000);
    expect(fromBrazil.direction).toMatch(/north/);
    // From Spain's middle, France is a few hundred km to the north-east or north.
    const fromSpain = missDistance(world, 'FRA', shapes.get('ESP')!.labelPoint)!;
    expect(fromSpain.km).toBeGreaterThan(100);
    expect(fromSpain.km).toBeLessThan(600);
    expect(fromSpain.direction).toMatch(/^north/);
  });
});

describe('formatKm', () => {
  it('puts a thin space between thousands', () => {
    expect(formatKm(140)).toBe('140');
    expect(formatKm(1240)).toBe('1\u202f240');
  });
});
