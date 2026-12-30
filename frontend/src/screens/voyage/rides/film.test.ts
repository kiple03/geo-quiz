import { render } from '@testing-library/react';
import { createElement } from 'react';
import type { Stretch } from '../../../data/voyage';
import Crew from './Crew';
import { filmTrip, filmer } from './film';
import { planTrip } from './trip';

it('ends what goes round and round together with the rest', () => {
  const animate = vi.fn().mockReturnValue({});
  const element = { animate } as unknown as Element;
  const film = filmer(20_000);
  film.loop(element, 0.9, 0.25, (age) => ({ opacity: 1 - age }));

  const [frames, { duration, delay, iterations }] = animate.mock.calls[0];
  expect(frames).toEqual([{ opacity: 1 }, { opacity: 0 }]);
  // A quarter of a round has passed when the way begins.
  expect(delay).toBeCloseTo(-225);
  expect(delay + iterations * duration).toBeCloseTo(20_000);
  expect(film.animations).toHaveLength(1);
});

it('leaves out the moments of a rest, but where it begins and ends', () => {
  const animate = vi.fn().mockReturnValue({});
  const film = filmer(1000);
  const x = (t: number) => Math.max(0.2, Math.min(0.8, t));
  film.move({ animate } as unknown as Element, (t) => ({ opacity: x(t) }));

  const frames = animate.mock.calls[0][0] as { opacity: number; offset: number }[];
  expect(frames.length).toBeLessThan(20);
  expect(frames[0].offset).toBe(0);
  expect(frames.at(-1)!.offset).toBe(1);
  // Straight between those that are left, it is where it was.
  for (let t = 0; t < 1; t += 0.04) {
    const next = frames.findIndex(({ offset }) => offset > t + 1e-9);
    const [a, b] = [frames[next - 1], frames[next]];
    const share = (t - a.offset) / (b.offset - a.offset);
    expect(a.opacity + (b.opacity - a.opacity) * share).toBeCloseTo(x(t));
  }
});

it.each(['steamer', 'submarine'] as const)(
  'leaves a %s still where the crew rests on it',
  (kind) => {
    const craft = { kind, url: 'ship.webp', crewUrl: 'steps.webp' };
    const way: Stretch[] = [{ ride: null, craft, from: 0, to: 2000 }];
    const { container } = render(createElement(Crew, { way }));
    const frames = new Map<Element, Keyframe[]>();
    Element.prototype.animate = function (this: Element, given) {
      frames.set(this, given as Keyframe[]);
      return {} as Animation;
    };
    const trip = planTrip(way, []);
    filmTrip(filmer(trip.length * 1000), container, way, trip, 1);
    // @ts-expect-error jsdom has none.
    delete Element.prototype.animate;

    const body = frames.get(container.querySelector('[data-craft="body"]')!)!;
    const height = ({ transform }: Keyframe) =>
      Number(/translateY\((.+?)px/.exec(String(transform))![1]);
    expect(height(body[0])).toBeCloseTo(0);
    expect(height(body.at(-1)!)).toBeCloseTo(0);
    expect(Math.max(...body.map(height))).toBeGreaterThan(1);
    if (kind === 'steamer') {
      for (const smoke of ['smoke-still', 'smoke-trails']) {
        const puffs = frames.get(container.querySelector(`[data-craft="${smoke}"]`)!)!;
        expect(puffs[0].opacity).toBeCloseTo(0);
        expect(puffs.at(-1)!.opacity).toBeCloseTo(0);
      }
    }
  },
);
