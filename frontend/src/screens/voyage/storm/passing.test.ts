import { CUT, passing } from './passing';

const phone = { page: 390, cloud: 525, crew: 195 };
const laptop = { page: 1280, cloud: 640, crew: 640 };

describe.each([
  ['a phone', phone],
  ['a laptop', laptop],
])('the storm’s back, rolling over %s', (_, page) => {
  it.each([
    [20, 12],
    [35, 35],
    [9, 9],
    [12, 3],
    [9, 0.5],
  ])('a way of %d s, where the crew is ashore after %d s', (duration, by) => {
    const { cut, rolled } = passing({ ...page, by, duration });
    // Out of sight at first and at the end, all of it.
    expect(cut(0) + (1 - CUT) * page.cloud).toBeCloseTo(0);
    expect(rolled(1)).toBeCloseTo(1);
    expect(cut(1) - CUT * page.cloud).toBeCloseTo(page.page);
    // It has left the crew by then, or as soon as it can.
    const left = cut(Math.max(by, 3) / duration) - CUT * page.cloud;
    expect(left).toBeGreaterThan(page.crew - 1);
  });

  it('knows when the cut is where', () => {
    const { cut, reaches } = passing({ ...page, by: 9, duration: 20 });
    expect(cut(reaches(100))).toBeCloseTo(100);
  });
});
