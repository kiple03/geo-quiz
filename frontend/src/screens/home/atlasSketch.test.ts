import countriesRaw from '../../../public/data/countries.json?raw';
import worldRaw from '../../../public/data/world.topo.json?raw';
import { geoPath } from 'd3-geo';
import { parseCountries, parseWorld } from '../../data/validate';
import { findRegionBySlug } from '../../game/regions';
import { countryCloseUp, regionOutline, sketchProjection, type Box } from './atlasSketch';

// The real map: a sketch's outline and fit depend on its shapes.
const world = parseWorld(JSON.parse(worldRaw));
const countries = parseCountries(JSON.parse(countriesRaw));
const BOX: Box = [
  [30, 30],
  [370, 330],
];

const inBox = ([x, y]: [number, number]) => x >= 30 && x <= 370 && y >= 30 && y <= 330;

describe('atlasSketch (ADR 0024)', () => {
  it("merges a region's countries into one outline, with no borders inside", () => {
    const africa = regionOutline(world, countries, findRegionBySlug('africa')!);
    // The mainland is one part, not 50 countries; islands are parts of their own.
    expect(africa.coordinates.length).toBeLessThan(60);
    expect(regionOutline(world, countries, findRegionBySlug('africa')!)).toBe(africa);
  });

  it("fits a region to the page by its frame, so Russia's east runs off Europe's page", () => {
    const europe = findRegionBySlug('europe')!;
    const projection = sketchProjection(regionOutline(world, countries, europe), europe, BOX);
    expect(inBox(projection([2.35, 48.86])!)).toBe(true); // Paris
    expect(inBox(projection([21, 52.2])!)).toBe(true); // Warsaw
    expect(inBox(projection([135, 48.5])!)).toBe(false); // Khabarovsk
  });

  it('fills the page with a region, not a corner of it', () => {
    const africa = findRegionBySlug('africa')!;
    const outline = regionOutline(world, countries, africa);
    const [[x0, y0], [x1, y1]] = geoPath(sketchProjection(outline, africa, BOX)).bounds(outline);
    // The box is 340 × 300: the region fills it one way or the other.
    expect(Math.max(x1 - x0, y1 - y0)).toBeGreaterThanOrEqual(299);
  });

  it('centres a close-up on the country', () => {
    const view = countryCloseUp(world, 'POL', [
      [0, 0],
      [240, 120],
    ]);
    const [x, y] = view!.projection([19, 52])!;
    expect(Math.abs(x - 120)).toBeLessThan(25);
    expect(Math.abs(y - 60)).toBeLessThan(25);
    expect(countryCloseUp(world, 'NOPE', BOX)).toBeNull();
  });
});
