import { traceLines, type Pen } from '../start/globeDrawing';
import { withoutCut } from './drawGlobe';
import { namePlace, OCEAN_NAMES } from './oceanNames';

/** How many strokes a pen was asked for. */
function countingPen() {
  const calls = { moves: 0, lines: 0 };
  const pen: Pen = {
    moveTo: () => calls.moves++,
    lineTo: () => calls.lines++,
    closePath: () => {},
  };
  return { pen, calls };
}

describe('the printed globe', () => {
  it('draws Antarctica without the way to the pole and back', () => {
    const coast = [
      [180, -84],
      [191.4, -84.6],
      [191.4, -90],
      [-168.6, -90],
      [-168.6, -84.6],
      [0, -70],
      [180, -84],
    ];
    expect(withoutCut(coast).map(([, lat]) => lat)).toEqual([-84, -84.6, -84.6, -70, -84]);
    const island = coast.slice(5).concat([[10, -60]], [[0, -70]]);
    expect(withoutCut(island)).toEqual(island);
  });

  it('leaves out the parts of a border behind the globe', () => {
    // Two points in front, two behind, one in front again; seen from [0, 0].
    const line = Float64Array.from([1, 0, 0, 0.8, 0.6, 0, -0.8, 0.6, 0, -1, 0, 0, 1, 0, 0]);
    const { pen, calls } = countingPen();
    traceLines(pen, [line], [0, 0]);
    expect(calls).toEqual({ moves: 2, lines: 1 });
  });

  it('shows an ocean name in front, fades it near the edge, and hides it behind', () => {
    const name = OCEAN_NAMES[0];
    const [lon, lat] = name.at;
    expect(namePlace(name, [lon, lat])).toMatchObject({ opacity: 1 });
    expect(namePlace(name, [lon, lat]).d).toMatch(/^M[\d.]+,[\d.]+L/);
    const near = namePlace(name, [lon, lat - 55]).opacity;
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(1);
    expect(namePlace(name, [lon + 180, -lat])).toEqual({ d: '', opacity: 0 });
  });
});
