import { filmer } from './film';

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
