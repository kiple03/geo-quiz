import { DOT_REACH, dotAt, dotLook, onGlobe } from './dots';

const PX = 200;
const malta = { id: 'MLT', at: [14.4, 35.9] as [number, number], breadth: 0.003 };
const near = { id: 'NEA', at: [15.4, 35.9] as [number, number], breadth: 0.003 };
const view = { centre: malta.at, pxPerRadian: PX, zoom: 1 };

describe('onGlobe', () => {
  it('puts the place faced in the middle, east to the right and north up', () => {
    expect(onGlobe([10, 50], [10, 50])).toMatchObject({ depth: expect.closeTo(1) as number });
    expect(onGlobe([20, 0], [0, 0]).x).toBeGreaterThan(0);
    expect(onGlobe([0, 20], [0, 0]).y).toBeLessThan(0);
    expect(onGlobe([180, 0], [0, 0]).depth).toBeCloseTo(-1);
  });
});

describe('dotLook', () => {
  it('fades towards the edge, and is gone behind the globe', () => {
    expect(dotLook(malta, 1, PX, 1).opacity).toBe(1);
    expect(dotLook(malta, 0.1, PX, 1).opacity).toBeGreaterThan(0);
    expect(dotLook(malta, 0.1, PX, 1).opacity).toBeLessThan(1);
    expect(dotLook(malta, -0.5, PX, 1).opacity).toBe(0);
  });

  it('goes once the country itself is wide enough to tap', () => {
    expect(dotLook(malta, 1, 16 / malta.breadth, 12).opacity).toBe(0);
  });
});

describe('dotAt', () => {
  it('finds the nearest dot within reach', () => {
    expect(dotAt([near, malta], [1, 1], view, DOT_REACH.touch)?.id).toBe('MLT');
    expect(dotAt([near, malta], [4, 0], view, DOT_REACH.touch)?.id).toBe('NEA');
    expect(dotAt([near, malta], [-15, 0], view, DOT_REACH.mouse)).toBeUndefined();
  });

  it('never finds one on the far side', () => {
    const behind = { ...view, centre: [-165.6, -35.9] as [number, number] };
    expect(dotAt([malta], [0, 0], behind, DOT_REACH.touch)).toBeUndefined();
  });
});
