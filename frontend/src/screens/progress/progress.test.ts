import countriesRaw from '../../../public/data/countries.json?raw';
import { REGIONS } from '../../game/regions';
import { parseCountries } from '../../data/validate';
import type { GlobeMap } from '../../data/progress';
import { fixtureCountries } from '../../test/fixtures';
import {
  dragged,
  globeSize,
  onSphere,
  placeAt,
  project,
  projectionOf,
  MAX_ZOOM,
  regionView,
  clampZoom,
  shift,
  viewsBetween,
  WHOLE_GLOBE,
} from './globeView';
import { countStates, globeCountries, shadesFor, SHADES } from './states';

const countries = parseCountries(JSON.parse(countriesRaw) as unknown);

describe('states', () => {
  it('counts countries by state, of a region, without territories (ADR 0027)', () => {
    const map: GlobeMap = new Map([
      ['AAA', 'discovered'],
      ['GGG', 'spotted'],
    ]);
    const territory = { ...fixtureCountries[0], id: 'GGG', isCountry: false };
    const all = globeCountries([...fixtureCountries, territory]);
    expect(countStates(map, all)).toEqual({ discovered: 1, spotted: 0, undiscovered: 1 });
    expect(globeCountries(fixtureCountries, ['Africa']).map((c) => c.id)).toEqual(['BBB']);
  });

  it('never gives two neighbours of a region the same shade', () => {
    for (const region of REGIONS) {
      const own = globeCountries(countries, [region.name]);
      const shades = shadesFor(own);
      for (const country of own) {
        expect(shades.get(country.id)).toBeLessThan(SHADES);
        for (const next of country.borders ?? []) {
          if (shades.has(next))
            expect([next, shades.get(next)]).not.toEqual([next, shades.get(country.id)]);
        }
      }
    }
  });
});

describe('globeView', () => {
  it('turns with the drag, round the world, and never over a pole', () => {
    const view = { centre: [0, 0] as [number, number], zoom: 2 };
    const turned = dragged(view, [-100, 0], 100);
    expect(turned.centre[0]).toBeCloseTo(180 / Math.PI);
    expect(turned.zoom).toBe(2);
    expect(dragged({ ...view, centre: [179, 0] }, [-10, 0], 100).centre[0]).toBeLessThan(0);
    expect(dragged(view, [0, 10_000], 100).centre[1]).toBe(80);
  });

  it('goes from one view to another and ends exactly there', () => {
    const to = regionView('Europe');
    const at = viewsBetween(WHOLE_GLOBE, to);
    expect(at(0).zoom).toBe(1);
    expect(at(0.5).zoom).toBeGreaterThan(1);
    expect(at(1)).toEqual(to);
    expect(clampZoom(99)).toBe(MAX_ZOOM);
    expect(regionView('Nowhere')).toEqual(WHOLE_GLOBE);
  });

  it('keeps the whole globe at every zoom, and stretches what is in its middle', () => {
    const size = globeSize(500, 400);
    const at = [20, 47] as [number, number];
    for (const zoom of [1, 3, MAX_ZOOM]) {
      const projection = projectionOf({ centre: [14, 45], zoom }, size);
      const { x, y } = project(onSphere(at), projection);
      if (zoom === 3) {
        // Back to the same place, and always on the globe.
        const back = placeAt([x, y], projection)!;
        expect(back[0]).toBeCloseTo(at[0]);
        expect(back[1]).toBeCloseTo(at[1]);
      }
      expect(Math.hypot(x - 250, y - 200)).toBeLessThanOrEqual(size.radius);
      expect(placeAt([250 + size.radius + 1, 200], projection)).toBeNull();
    }
    const near = (zoom: number) =>
      project(onSphere(at), projectionOf({ centre: [14, 45], zoom }, size)).x - 250;
    expect(near(3)).toBeGreaterThan(2.5 * near(1));
    // What is further off than the horizon is out of sight.
    const far = projectionOf({ centre: [14, 45], zoom: MAX_ZOOM }, size);
    expect(project(onSphere([40, 45]), far).depth).toBeLessThan(0);
  });

  it('moves the hatching the short way round', () => {
    const [x] = shift({ centre: [179, 0], zoom: 1 }, { centre: [-179, 0], zoom: 1 }, 100);
    expect(Math.abs(x)).toBeLessThan(5);
  });
});
