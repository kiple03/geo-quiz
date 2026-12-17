import { geoArea, geoOrthographic, geoPath } from 'd3-geo';
import worldRaw from '../../../public/data/world.topo.json?raw';
import { parseWorld } from '../../data/validate';
import { fixtureCountries, fixtureWorld } from '../../test/fixtures';
import { centreFor, drawGlobe, globeScene, globeShapes, landPath } from './globeDrawing';

describe('the start screen globe', () => {
  it('faces a region, the whole world, or the middle of several regions', () => {
    expect(centreFor(['Europe'])).toEqual([14, 52]);
    expect(centreFor([])).toEqual([10, 20]);
    const [lon, lat] = centreFor(['Europe', 'Africa']);
    expect(lon).toBeCloseTo(16.6, 0);
    expect(lat).toBeGreaterThan(2);
    expect(lat).toBeLessThan(52);
  });

  it("tints the round's countries, or only marks their capitals", () => {
    const tinted = globeScene(fixtureWorld, fixtureCountries, ['Europe'], 'countries');
    expect(tinted.tinted.features.map((f) => f.id)).toEqual(['AAA']);
    expect(tinted.plain.features.map((f) => f.id)).toEqual(['BBB', 'NEU']);
    expect(tinted.capitals).toEqual([]);

    const marked = globeScene(fixtureWorld, fixtureCountries, [], 'capitals');
    expect(marked.tinted.features).toEqual([]);
    expect(marked.capitals).toEqual([[5, 5]]);
  });

  it('keeps every thinned shape wound as d3-geo expects: less than half the sphere', () => {
    // The real map: thinning turned one of the Solomon Islands round, which tinted the
    // whole globe.
    for (const shape of globeShapes(parseWorld(JSON.parse(worldRaw)))) {
      expect(geoArea(shape)).toBeLessThan(2 * Math.PI);
    }
  });

  it("keeps small countries' outlines, and leaves out only shapes too small to see", () => {
    const shapes = globeShapes(parseWorld(JSON.parse(worldRaw)));
    const points = (id: string) => {
      const geometry = shapes.find((shape) => shape.id === id)?.geometry;
      if (geometry?.type === 'Polygon') return geometry.coordinates[0].length;
      if (geometry?.type === 'MultiPolygon')
        return Math.max(...geometry.coordinates.map((p) => p[0].length));
      return 0;
    };
    // Djibouti came down to a sliver, Lebanon and Luxembourg to nothing (one per degree).
    expect(points('DJI')).toBeGreaterThanOrEqual(8);
    expect(points('LBN')).toBeGreaterThanOrEqual(8);
    expect(points('LUX')).toBeGreaterThanOrEqual(6);
    expect(points('SGP')).toBeGreaterThan(0);
    expect(points('VAT')).toBe(0);
  });

  it('marks only the capitals on the near side', () => {
    const scene = globeScene(fixtureWorld, fixtureCountries, [], 'capitals');
    expect(drawGlobe(scene, [5, 5]).capitalDots).not.toBe('');
    expect(drawGlobe(scene, [-175, -5]).capitalDots).toBe('');
  });

  it('draws each shape where d3-geo would, from any side', () => {
    const box = (d: string) => {
      const numbers = (d.match(/-?[\d.]+/g) ?? []).map(Number);
      const xs = numbers.filter((_, i) => i % 2 === 0);
      const ys = numbers.filter((_, i) => i % 2 === 1);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    const shapes = globeShapes(parseWorld(JSON.parse(worldRaw)));
    for (const centre of [
      [10, 20],
      [-100, 45],
      [170, -20],
    ] as [number, number][]) {
      const path = geoPath(
        geoOrthographic()
          .rotate([-centre[0], -centre[1]])
          .scale(480)
          .translate([500, 500])
          .precision(1),
      ).digits(1);
      for (const shape of shapes) {
        const expected = path(shape) ?? '';
        const drawn = landPath([shape], centre);
        expect(drawn === '', String(shape.id)).toBe(expected === '');
        if (!expected) continue;
        const [a, b] = [box(drawn), box(expected)];
        a.forEach((v, i) => expect(Math.abs(v - b[i]), String(shape.id)).toBeLessThan(1.5));
      }
    }
  });
});
