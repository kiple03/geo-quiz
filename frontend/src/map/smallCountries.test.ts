import { geoContains } from 'd3-geo';
import countriesRaw from '../../public/data/countries.json?raw';
import worldRaw from '../../public/data/world.topo.json?raw';
import { parseCountries, parseWorld } from '../data/validate';
import { REGIONS } from '../game/regions';
import {
  geoShapeOf,
  getMapGeometry,
  projectBox,
  toLonLat,
  toMapPoint,
  WORLD_VIEW,
  type MapShape,
} from './geometry';
import { isSmallCountry, layoutDots, pickCountry, type MapScale } from './smallCountries';
import { MAX_ZOOM, visibleExtent } from './useMapZoom';

const world = parseWorld(JSON.parse(worldRaw));
const countries = parseCountries(JSON.parse(countriesRaw));
const { shapes, width, height } = getMapGeometry(world);
const byId = new Map(shapes.map((s) => [s.id, s]));
const shape = (id: string) => byId.get(id)!;

const at = (pxPerUnit: number): MapScale => ({ pxPerUnit, deepest: false, around: width });

/** The country drawn at a point, among these. */
function landAt(play: readonly MapShape[], point: [number, number]): MapShape | undefined {
  const lonLat = toLonLat(point);
  return play.find((s) => {
    const [[x0, y0], [x1, y1]] = s.bounds;
    const near = point[0] >= x0 && point[0] <= x1 && point[1] >= y0 && point[1] <= y1;
    return near && geoContains(geoShapeOf(world, s.id)!, lonLat);
  });
}

function pick(play: readonly MapShape[], point: [number, number], scale: MapScale, touch: boolean) {
  const small = play.filter((s) => isSmallCountry(s));
  const dots = layoutDots(small, scale);
  return pickCountry({ ...scale, point, land: landAt(play, point), small, dots, touch });
}

describe('isSmallCountry', () => {
  it('has every microstate and island nation that is hard to click', () => {
    const names = countries
      .filter((c) => c.isCountry && isSmallCountry(shape(c.id)))
      .map((c) => c.id);
    for (const id of 'VAT MCO SMR LIE AND MLT LUX CYP SGP BHR MDV'.split(' ')) {
      expect(names).toContain(id);
    }
    for (const id of 'ATG KNA DMA LCA VCT GRD BRB TTO BHS JAM'.split(' ')) {
      expect(names).toContain(id);
    }
    for (const id of 'NRU TUV PLW MHL FSM KIR TON WSM VUT SLB FJI'.split(' ')) {
      expect(names).toContain(id);
    }
    // Thin ones, for their tap area.
    expect(names).toEqual(expect.arrayContaining(['GMB', 'BRN']));
    expect(names).toEqual(expect.not.arrayContaining(['MNE', 'BEL', 'CHE', 'SVN', 'ISL', 'CUB']));
  });
});

describe('layoutDots', () => {
  const europe = ['VAT', 'SMR', 'MCO', 'LIE', 'AND', 'MLT'].map(shape);

  it('never lets two dots overlap, at any zoom', () => {
    const small = shapes.filter((s) => isSmallCountry(s));
    for (const pxPerUnit of [0.3, 0.8, 1.6, 4, 10, 25]) {
      const dots = layoutDots(small, at(pxPerUnit));
      dots.forEach((a, i) => {
        for (const b of dots.slice(i + 1)) {
          const apart = Math.hypot(a.x - b.x, a.y - b.y) * pxPerUnit;
          expect(apart).toBeGreaterThanOrEqual(a.radius + b.radius);
        }
      });
    }
  });

  it('makes one crowd of dots too close to draw apart, and parts them on zooming in', () => {
    expect(layoutDots(europe, at(0.5)).some((d) => d.shapes.length > 1)).toBe(true);
    expect(layoutDots(europe, at(6))).toHaveLength(europe.length);
  });

  it('drops a dot once its country can be seen by itself', () => {
    expect(layoutDots([shape('CYP')], at(1))).toHaveLength(1);
    expect(layoutDots([shape('CYP')], at(6))).toHaveLength(0);
  });

  it('keeps every country its own dot at the deepest zoom', () => {
    const dots = layoutDots(
      shapes.filter((s) => isSmallCountry(s)),
      { pxPerUnit: 36.8, deepest: true },
    );
    expect(dots.every((d) => d.shapes.length === 1)).toBe(true);
  });
});

describe('pickCountry', () => {
  it('zooms in for a finger on a small country with another one under it too', () => {
    const play = [shape('QAT'), shape('BHR')];
    const point = shape('QAT').labelPoint;
    expect(pick(play, point, at(2.4), true)).toMatchObject({ kind: 'zoom' });
    // A mouse points exactly, and zoomed in a finger has room.
    expect(pick(play, point, at(2.4), false)).toEqual({ kind: 'country', id: 'QAT' });
    expect(pick(play, point, at(15), true)).toEqual({ kind: 'country', id: 'QAT' });
  });

  const europe = countries.filter((c) => c.region === 'Europe' && c.isCountry);
  const play = europe.map((c) => shape(c.id));
  const beside = (id: string, px: number, pxPerUnit: number): [number, number] => {
    const [x, y] = shape(id).labelPoint;
    return [x, y + px / pxPerUnit];
  };

  it('gives a small island 20 px around it to a finger, 8 to a mouse', () => {
    expect(pick(play, beside('MLT', 18, 1.6), at(1.6), true)).toEqual({
      kind: 'country',
      id: 'MLT',
    });
    expect(pick(play, beside('MLT', 18, 1.6), at(1.6), false)).toBeNull();
    expect(pick(play, beside('MLT', 7, 1.6), at(1.6), false)).toEqual({
      kind: 'country',
      id: 'MLT',
    });
  });

  it('leaves big neighbours their land', () => {
    for (const id of ['DEU', 'FRA', 'ESP']) {
      for (const touch of [true, false]) {
        expect(pick(play, shape(id).labelPoint, at(4), touch)).toEqual({ kind: 'country', id });
      }
    }
  });

  it('zooms in, rather than guess, where a finger covers a small country and its narrow neighbour', () => {
    expect(pick(play, shape('CHE').labelPoint, at(1.6), true)).toMatchObject({ kind: 'zoom' });
    // A mouse is exact.
    expect(pick(play, shape('LIE').labelPoint, at(1.6), false)).toEqual({
      kind: 'country',
      id: 'LIE',
    });
  });

  it('widens thin countries for a finger', () => {
    const africa = countries.filter((c) => c.region === 'Africa').map((c) => shape(c.id));
    const scale = at(16);
    // 6 px outside Gambia's north border, on Senegal.
    const [[x0, y0], [x1]] = shape('GMB').bounds;
    let y = y0;
    const x = (x0 + x1) / 2;
    while (landAt(africa, [x, y])?.id !== 'GMB') y += 0.01;
    expect(pick(africa, [x, y - 6 / 16], scale, true)).toEqual({ kind: 'country', id: 'GMB' });
    expect(pick(africa, [x, y - 6 / 16], scale, false)).toEqual({ kind: 'country', id: 'SEN' });
  });

  // The middle of a bent country can lie in its neighbour, or in the sea (Cuba); those can't be
  // tested this way. One with a dot (an atoll) is tapped on its dot.
  // Italy's middle is beside San Marino, whose dot may rightly get a tap there.
  const AIM: Record<string, [number, number]> = { ITA: toMapPoint([9.5, 45.3]) };
  const frames = { phone: [304, 266], laptop: [776, 479] } as const;
  const views = [...REGIONS.map((r) => ({ name: r.name, frame: r.frame })), { name: 'World' }];
  it.each(views.flatMap((view) => [true, false].map((territories) => ({ ...view, territories }))))(
    'reaches every country, $name (territories: $territories)',
    (view) => {
      const inRound = countries.filter(
        (c) =>
          (view.name === 'World' || c.region === view.name) && (view.territories || c.isCountry),
      );
      const playing = inRound.map((c) => shape(c.id));
      for (const [screen, [w, h]] of Object.entries(frames)) {
        const perUnit = Math.min(w / width, h / height);
        const [[left, top], [right, bottom]] = visibleExtent(
          { width: w, height: h },
          width,
          height,
        );
        const box = 'frame' in view && view.frame ? projectBox(view.frame) : WORLD_VIEW;
        const home = Math.min(
          (right - left) / (box[1][0] - box[0][0]),
          (bottom - top) / (box[1][1] - box[0][1]),
        );
        const deepest = MAX_ZOOM * 1.15;
        for (const s of playing) {
          const middle = landAt(playing, s.labelPoint);
          if (middle ? middle !== s : !isSmallCountry(s)) continue;
          let scale: MapScale = at(Math.max(1, home) * perUnit);
          let taps = 0;
          let answer;
          do {
            taps++;
            // What the player sees there: the country, its dot, or the crowd it is in.
            const dot = layoutDots(
              playing.filter((s) => isSmallCountry(s)),
              scale,
            ).find((d) => d.shapes.includes(s));
            const aim: [number, number] = dot ? [dot.x, dot.y] : (AIM[s.id] ?? s.labelPoint);
            answer = pick(playing, aim, scale, screen === 'phone');
            if (answer?.kind !== 'zoom') break;
            const [[x0, y0], [x1, y1]] = answer.bounds;
            const fit = Math.min(w / (x1 - x0 || 1e-9), h / (y1 - y0 || 1e-9)) / 1.5;
            const next = Math.max(scale.pxPerUnit * 1.5, Math.min(answer.pxPerUnit, fit));
            scale = { ...at(Math.min(deepest, next)), deepest: next >= deepest };
          } while (taps < 9);
          expect(answer, `${s.id} on a ${screen}`).toEqual({ kind: 'country', id: s.id });
          expect(taps, `${s.id} on a ${screen}`).toBeLessThanOrEqual(4);
        }
      }
    },
  );
});

describe("across the map's cut", () => {
  // Two small islands, 4 units apart across the cut of a map 1000 wide.
  const island = (id: string, x: number): MapShape => ({
    ...shape('MLT'),
    id,
    d: `M${x},100L${x + 0.1},100L${x + 0.1},100.1Z`,
    labelPoint: [x, 100],
  });
  const both = [island('LEFT', 2), island('RIGHT', 998)];

  it('puts neighbours in one crowd, and zooms in on both', () => {
    const [crowd, ...rest] = layoutDots(both, at(1));
    expect(rest).toEqual([]);
    expect(crowd.shapes).toHaveLength(2);
    expect(Math.abs(crowd.x % 1000)).toBeLessThan(1);
    const answer = pickCountry({
      ...at(1),
      point: [999.5, 100],
      small: both,
      dots: [crowd],
      touch: true,
    });
    expect(answer?.kind).toBe('zoom');
    const [[x0], [x1]] = answer?.kind === 'zoom' ? answer.bounds : [[NaN], [NaN]];
    expect(x1 - x0).toBeCloseTo(4);
  });

  it('gives a click on one side to the island just over the cut', () => {
    const dots = layoutDots(both, at(10));
    expect(dots).toHaveLength(2);
    const answer = pickCountry({
      ...at(10),
      point: [1, 100],
      small: [both[1]],
      dots: dots.slice(1),
      touch: true,
    });
    expect(answer).toBeNull(); // 30 px away
    expect(
      pickCountry({
        ...at(10),
        point: [999.5, 100],
        small: both,
        dots,
        touch: false,
      }),
    ).toBeNull(); // 15 px and 25 px: out of a mouse's reach
    expect(
      pickCountry({ ...at(5), point: [1, 100], small: [both[1]], dots: [], touch: true }),
    ).toEqual({ kind: 'country', id: 'RIGHT' });
  });
});
