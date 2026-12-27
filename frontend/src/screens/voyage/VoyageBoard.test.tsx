import { render } from '@testing-library/react';
import type { VoyageEntry } from '../../data/voyage';
import VoyageBoard from './VoyageBoard';

const PLAYERS = ['Ida', 'Ann', 'Ola', 'Per'].map((username, i): VoyageEntry => ({
  rank: i + 1,
  username,
  score: 10,
  durationMs: 30_000 + i,
  you: false,
}));

function show(players: number, scene: 'sea' | null) {
  const { container } = render(<VoyageBoard entries={PLAYERS.slice(0, players)} scene={scene} />);
  return {
    pictures: [...container.querySelectorAll('source, img')].map(
      (picture) => /[\w-]+\.webp/.exec(picture.outerHTML)?.[0],
    ),
    free: container.querySelectorAll('.voyage-leader--free').length,
  };
}

describe('VoyageBoard', () => {
  it('draws the free places while fewer than three have finished', () => {
    expect(show(0, null)).toEqual({ pictures: ['foot-wide-0.webp', 'foot-0.webp'], free: 3 });
    expect(show(1, 'sea')).toEqual({ pictures: ['sea-wide-1.webp', 'sea-1.webp'], free: 2 });
    expect(show(2, 'sea')).toEqual({ pictures: ['sea-wide-2.webp', 'sea-2.webp'], free: 1 });
    expect(show(4, 'sea')).toEqual({ pictures: ['sea-wide.webp', 'sea.webp'], free: 0 });
  });
});
