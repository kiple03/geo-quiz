import { geoArea } from 'd3-geo';
import worldRaw from '../../../public/data/world.topo.json?raw';
import { parseWorld } from '../../data/validate';
import { fixtureCountries, fixtureWorld } from '../../test/fixtures';
import { centreFor, drawGlobe, globeScene, globeShapes } from './globeDrawing';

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
});
