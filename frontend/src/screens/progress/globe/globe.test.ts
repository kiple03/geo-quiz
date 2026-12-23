import countriesRaw from '../../../../public/data/countries.json?raw';
import worldRaw from '../../../../public/data/world.topo.json?raw';
import { parseCountries, parseWorld } from '../../../data/validate';
import { globeSize, onSphere, project, projectionOf } from '../globeView';
import { globeCountries } from '../states';
import { LINE, lineKinds, segmentsOf } from './arcs';
import { flagBox, flagPlaces, toneFlag } from './flagPlaces';
import { globeLand, shapeAt } from './globeLand';
import { dotAt, dotOpacity, globePlaces, pickPlace } from './marks';

const countries = parseCountries(JSON.parse(countriesRaw) as unknown);
const land = globeLand(parseWorld(JSON.parse(worldRaw) as unknown));

describe('globeLand', () => {
  it('has every country of the globe, with its capital, and no territory', () => {
    const places = globePlaces(land, countries);
    expect(places.map((p) => p.id).sort()).toEqual(
      globeCountries(countries)
        .map((c) => c.id)
        .sort(),
    );
    expect(places[0].id).toBe('RUS');
    expect(places.some((p) => p.id === 'FRO')).toBe(false);
  });

  it('finds the country at a place, also past 180° and in a hole of another', () => {
    expect(shapeAt(land, [10, 51])).toBe('DEU');
    expect(shapeAt(land, [28.2, -29.5])).toBe('LSO');
    expect(shapeAt(land, [-175, 66.5])).toBe('RUS');
    expect(shapeAt(land, [-30, 30])).toBeUndefined();
  });

  it('knows which countries are too small to see', () => {
    expect(land.shapes.get('MLT')?.small).toBe(true);
    expect(land.shapes.get('BEL')?.small).toBe(false);
  });
});

describe('the lines', () => {
  it('are a coast, a border, or a faint border between two undiscovered countries', () => {
    const kinds = lineKinds(
      Int32Array.of(-1, 0, 1, 2),
      [['NOR'], ['NOR', 'SWE'], ['FIN', 'SWE']],
      (id) => id === 'NOR',
    );
    expect([...kinds]).toEqual([LINE.grid, LINE.coast, LINE.border, LINE.faintBorder]);
  });

  it('go from place to place, two ends for each', () => {
    const { ends, arc } = segmentsOf(land);
    expect(ends).toHaveLength(arc.length * 6);
    expect(Math.hypot(ends[0], ends[1], ends[2])).toBeCloseTo(1);
  });
});

describe('dots', () => {
  const projection = projectionOf({ centre: [14, 36], zoom: 1 }, globeSize(400, 400));

  it('mean a small country near them, not one out of reach', () => {
    const places = globePlaces(land, countries);
    expect(dotAt(places, [205, 203], projection, 20)?.id).toBe('MLT');
    expect(dotAt(places, [205, 260], projection, 20)).toBeUndefined();
  });

  it('leave a larger country its own land, but for the dots themselves', () => {
    const places = globePlaces(land, countries);
    const italy = projectionOf({ centre: [12.5, 42.5], zoom: 1 }, globeSize(375, 375));
    const pick = (at: [number, number], touch: boolean) => {
      const { x, y } = project(onSphere(at), italy);
      return pickPlace(places, land, [x, y], italy, touch)?.id;
    };
    for (const touch of [true, false]) {
      expect(pick([15.5, 41], touch)).toBe('ITA');
      expect(pick([12.46, 43.94], touch)).toBe('SMR');
    }
    // At sea a finger needn't be exact.
    expect(pick([14.4, 34.5], true)).toBe('MLT');
  });

  it('fade towards the edge and as the country grows', () => {
    expect(dotOpacity(0.005, 1, 186)).toBe(1);
    expect(dotOpacity(0.005, 0.1, 186)).toBeGreaterThan(0);
    expect(dotOpacity(0.005, 0.1, 186)).toBeLessThan(1);
    expect(dotOpacity(0.1, 1, 186)).toBe(0);
  });
});

describe('flags', () => {
  it('gives far-off parts a flag of their own, and none is lost', () => {
    const france = land.shapes.get('FRA')!;
    const places = flagPlaces(france);
    expect(places.flatMap((p) => p.parts)).toHaveLength(france.parts.length);
    // The mainland with Corsica, and French Guiana across the ocean.
    expect(places[0].parts.length).toBeGreaterThan(1);
    expect(places[0].west).toBeGreaterThan(-10);
    expect(places.some((p) => p.east < -50 && p.north < 10)).toBe(true);
  });

  it('covers its place', () => {
    for (const id of ['CHL', 'RUS', 'NOR', 'CHE']) {
      const [place] = flagPlaces(land.shapes.get(id)!);
      const { x, y, width, height } = flagBox(place);
      expect(x).toBeLessThanOrEqual(place.west);
      expect(x + width).toBeGreaterThanOrEqual(place.east);
      expect(-y).toBeGreaterThanOrEqual(place.north);
      expect(-y - height).toBeLessThanOrEqual(place.south);
    }
  });

  it('is toned like print: white as paper, black as ink', () => {
    const data = Uint8ClampedArray.of(255, 255, 255, 255, 0, 0, 0, 255);
    toneFlag(data);
    expect(data[2]).toBeLessThan(data[0]);
    expect(data[4]).toBeGreaterThan(0);
    expect(data[3]).toBe(255);
  });
});
