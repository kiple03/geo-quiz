import { fireEvent, render } from '@testing-library/react';
import type { Craft, Stretch } from '../../../data/voyage';
import Crew from './Crew';
import Dive from './Dive';
import { WAVE } from './film';

const craft = (kind: Craft['kind']): Craft => ({
  kind,
  url: `${kind}.webp`,
  crewUrl: `${kind}-steps.webp`,
});

it('has the pictures of a craft on its way only as long as it is to move', () => {
  const way: Stretch[] = [
    { ride: null, from: 0, to: 0 },
    { ride: null, craft: craft('steamer'), from: 700, to: 2300 },
    {
      ride: null,
      from: 4000,
      to: 4000,
      pack: [{ craft: craft('pack'), from: 2600, to: 4300 }],
    },
  ];
  const { container, rerender } = render(<Crew way={way} setsOff />);
  expect(container.innerHTML).toContain('steamer-steps.webp');
  expect(container.innerHTML).toContain('pack-steps.webp');

  rerender(<Crew way={way} arrived />);
  expect(container.querySelectorAll('.journey-craft img')).toHaveLength(2);
  expect(container.innerHTML).not.toContain('-steps.webp');
});

it('keeps the crew on the yaks it rests on, and tells when they are loaded', () => {
  const way: Stretch[] = [{ ride: null, craft: craft('yaks'), from: 400, to: 4000 }];
  const onLoaded = vi.fn();
  const { container } = render(<Crew way={way} arrived onLoaded={onLoaded} />);
  const team = container.querySelector<HTMLElement>('[data-craft="team"]')!;
  expect(team.style.backgroundImage).toContain('yaks-steps.webp');
  expect(team.style.opacity).toBe('');

  // The painting waits for it.
  fireEvent.load(container.querySelector('.journey-craft img')!);
  expect(onLoaded).toHaveBeenCalledOnce();
});

it('has a waterline as long as the widest, lowest view, wherever its waves are', () => {
  const reef = { url: 'reef.webp', from: 0, width: 3600 };
  const { container } = render(<Dive craft={craft('submarine')} reef={reef} />);
  const line = container.querySelector<SVGElement>('.journey-waterline')!;
  // 1320 px wide and 240 high (`Journey.css`), and it goes on by most of a wave.
  const widest = (1320 / 240) * 800;
  expect(Number(line.style.getPropertyValue('--width'))).toBeGreaterThan(widest + 0.88 * WAVE);
});
