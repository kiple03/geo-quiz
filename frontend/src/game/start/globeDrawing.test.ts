import { geoArea } from 'd3-geo';
import worldRaw from '../../../public/data/world.topo.json?raw';
import { parseWorld } from '../../data/validate';
import { fixtureCountries, fixtureWorld } from '../../test/fixtures';
import { centreFor, drawGlobe, globeScene, globeShapes, interpolateCentre } from './globeDrawing';

describe('the start screen globe', () => {
  it('faces a region, the whole world, or the middle of several regions', () => {
    expect(centreFor(['Europe'])).toEqual([14, 52]);
    expect(centreFor([])).toEqual([10, 20]);
    const [lon, lat] = centreFor(['Europe', 'Africa']);
    expect(lon).toBeCloseTo(16.6, 0);
    expect(lat).toBeGreaterThan(2);
    expect(lat).toBeLessThan(52);
  });

  it('turns the short way round, also across 180°', () => {
    expect(interpolateCentre([170, 0], [-170, 0], 0.5)).toEqual([180, 0]);
    expect(interpolateCentre([14, 52], [148, -22], 1)).toEqual([148, -22]);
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

  it('marks only the capitals on the near side', () => {
    const scene = globeScene(fixtureWorld, fixtureCountries, [], 'capitals');
    expect(drawGlobe(scene, [5, 5]).capitalDots).not.toBe('');
    expect(drawGlobe(scene, [-175, -5]).capitalDots).toBe('');
  });
});
