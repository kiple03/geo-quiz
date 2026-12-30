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
